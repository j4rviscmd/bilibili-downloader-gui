import { configureStore } from '@reduxjs/toolkit'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import settingsReducer, { setSettings } from '@/features/settings/settingsSlice'
import downloadStatusReducer from '@/shared/downloadStatus/downloadStatusSlice'
import progressReducer from '@/shared/progress/progressSlice'
import { toast } from '@/shared/ui/toast'
import { mockInvoke } from '@/test/test-utils'
import queueReducer, {
  cancelDownload,
  cancelParentDownloads,
  enqueueBatch,
  enqueuePlaylistSelection,
  enqueueSession,
  updateQueueItem,
} from './queueSlice'
import {
  clampConcurrency,
  createQueueRunner,
  type PartResolver,
  type QueueRunnerStore,
  type ResolvedPart,
} from './runner'
import type { DownloadPartPayload } from './types'

// Toast/i18n are presentation-only in the runner's error path — mock them
// so assertions focus on queue transitions without jsdom side effects.
vi.mock('@/shared/ui/toast', () => ({
  toast: { error: vi.fn(), info: vi.fn() },
}))
vi.mock('@/i18n', () => ({
  default: {
    t: (key: string, opts?: Record<string, unknown>) =>
      `${key}${opts ? `:${JSON.stringify(opts)}` : ''}`,
  },
}))
const { mockNotifyInBackground } = vi.hoisted(() => ({
  mockNotifyInBackground: vi.fn(),
}))
vi.mock('@/shared/lib/osNotification', () => ({
  notifyInBackground: mockNotifyInBackground,
}))

const resolveNone: PartResolver = async () => {
  throw new Error('unexpected resolve')
}

type TestStore = ReturnType<typeof createTestStore>

function createTestStore() {
  return configureStore({
    reducer: {
      queue: queueReducer,
      progress: progressReducer,
      downloadStatus: downloadStatusReducer,
      settings: settingsReducer,
    },
  })
}

/** Sets the runner cap (clamped to 1..4 by the runner). */
function setCap(n: number) {
  store.dispatch(setSettings({ maxConcurrentDownloads: n }))
}
let store: TestStore

const items = () => store.getState().queue
const parentOf = (videoId: string) =>
  items().find((i) => i.kind === 'parent' && i.videoId === videoId)!

function payload(cid: number): DownloadPartPayload {
  return {
    videoId: 'BV1test',
    cid,
    filename: `part-${cid}`,
    quality: null,
    audioQuality: null,
    durationSeconds: 60,
    thumbnailUrl: null,
    page: cid,
    epId: null,
    subtitle: null,
    danmaku: false,
  }
}

function spec(partIndex: number, cid: number) {
  return {
    partIndex,
    cid,
    title: `P${partIndex}`,
    thumbnailUrl: null,
    expectedStages: { audioStage: true, mergeStage: true },
    payload: payload(cid),
  }
}

function enqueueTwoPartSession(videoId: string, baseCid: number) {
  // Cast: the thunk is typed against the app RootState; the minimal test
  // store accepts the same action shape.
  store.dispatch(
    enqueueSession({
      videoId,
      videoTitle: `title-${videoId}`,
      parts: [spec(1, baseCid), spec(2, baseCid + 1)],
    }) as never,
  )
}

const asRunnerStore = () => store as unknown as QueueRunnerStore

/** One macrotask per drain-tick interleaving. */
const tick = () => new Promise<void>((r) => setTimeout(r, 0))

async function settle(times = 6) {
  for (let i = 0; i < times; i++) await tick()
}

/** Deferred executor control: release or reject one claimed part. */
type Gate = { resolve: () => void; reject: (reason?: unknown) => void }

/** Executor that records starts and parks each part until its gate fires. */
function gatedExecutor(started: number[], gates: Map<number, Gate>) {
  return (p: DownloadPartPayload) =>
    new Promise<string>((resolve, reject) => {
      started.push(p.cid)
      gates.set(p.cid, {
        resolve: () => resolve(`/out/${p.cid}.mp4`),
        reject,
      })
    })
}

/** Enqueues one session with the given part count (cids 1..n). */
function enqueueParts(count: number) {
  store.dispatch(
    enqueueSession({
      videoId: 'BVa',
      videoTitle: 't',
      parts: Array.from({ length: count }, (_, i) => spec(i + 1, i + 1)),
    }) as never,
  )
}

function resolvedPart(n: number): ResolvedPart {
  return {
    cid: n,
    title: `P${n}`,
    thumbnailUrl: null,
    payload: payload(n),
  }
}

async function enqueueWholeVideo() {
  await (store.dispatch(
    enqueuePlaylistSelection({
      videos: [{ videoId: 'BVa', title: 'A', thumbnailUrl: null, parts: null }],
      settings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: null,
        danmaku: null,
        outputDir: null,
        outputSubdir: null,
      },
    }) as never,
  ) as unknown as Promise<void>)
}

describe('createQueueRunner', () => {
  beforeEach(() => {
    store = createTestStore()
  })
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('drains sessions FIFO and parts in partIndex order', async () => {
    enqueueTwoPartSession('BVa', 1)
    enqueueTwoPartSession('BVb', 10)

    const executed: number[] = []
    createQueueRunner(
      async (p) => {
        executed.push(p.cid)
        return `/out/${p.cid}.mp4`
      },
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    expect(executed).toEqual([1, 2, 10, 11])
    const parts = items().filter((i) => i.kind === 'part')
    expect(parts.every((p) => p.status === 'done')).toBe(true)
    expect(parts.every((p) => p.outputPath === `/out/${p.cid}.mp4`)).toBe(true)
    expect(
      items()
        .filter((i) => i.kind === 'parent')
        .every((p) => p.status === 'done'),
    ).toBe(true)
  })

  it('a per-part ERR::CANCELLED rejection skips the part and continues', async () => {
    enqueueTwoPartSession('BVa', 1)

    createQueueRunner(
      async (p) => {
        if (p.cid === 1) throw new Error('ERR::CANCELLED')
        return `/out/${p.cid}.mp4`
      },
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    const first = items().find((i) => i.kind === 'part' && i.cid === 1)!
    const second = items().find((i) => i.kind === 'part' && i.cid === 2)!
    expect(first.status).not.toBe('error')
    expect(second.status).toBe('done')
  })

  it('delegates ERR::UNAUTHORIZED part failures to the session-expiry handler', async () => {
    enqueueTwoPartSession('BVa', 1)
    const onSessionExpiry = vi.fn()
    createQueueRunner(
      async () => {
        throw new Error('ERR::UNAUTHORIZED session expired')
      },
      asRunnerStore,
      resolveNone,
      onSessionExpiry,
    ).start()
    await settle()

    expect(onSessionExpiry).toHaveBeenCalledTimes(2)
    expect(toast.error).not.toHaveBeenCalled()
    expect(mockNotifyInBackground).not.toHaveBeenCalled()
    const parts = items().filter((i) => i.kind === 'part')
    expect(parts.every((p) => p.status === 'error')).toBe(true)
  })

  it('a cancelling parent skips its remaining parts and finalizes orphans', async () => {
    // Serial slot: the sibling must still be PENDING when the cancel
    // lands, so its skip/finalize path is exercised (under the default
    // cap of 2 both parts claim together and the sibling runs).
    setCap(1)
    enqueueTwoPartSession('BVa', 1)
    enqueueTwoPartSession('BVb', 10)

    createQueueRunner(
      async (p) => {
        if (p.cid === 1) {
          // Simulate cancelParentDownloads landing mid-part: the subtree
          // flips to cancelling, then the executor rejects.
          await store.dispatch(
            cancelParentDownloads(parentOf('BVa').downloadId),
          )
          throw new Error('ERR::CANCELLED')
        }
        return `/out/${p.cid}.mp4`
      },
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    // BVa (cids 1,2) fully cancelled; BVb (cids 10,11) unaffected.
    const bvaParts = items().filter(
      (i) => i.kind === 'part' && (i.cid ?? 0) < 10,
    )
    expect(bvaParts.map((p) => p.status).sort()).toEqual([
      'cancelled',
      'cancelled',
    ])
    const bvbParts = items().filter(
      (i) => i.kind === 'part' && (i.cid ?? 0) >= 10,
    )
    expect(bvbParts.every((p) => p.status === 'done')).toBe(true)
  })

  it('a transient error marks the part error and continues the queue', async () => {
    enqueueTwoPartSession('BVa', 1)

    createQueueRunner(
      async (p) => {
        if (p.cid === 1) throw new Error('ERR::NETWORK blew up')
        return `/out/${p.cid}.mp4`
      },
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    const first = items().find((i) => i.kind === 'part' && i.cid === 1)!
    const second = items().find((i) => i.kind === 'part' && i.cid === 2)!
    expect(first.status).toBe('error')
    expect(first.errorMessage).toContain('ERR::NETWORK')
    expect(second.status).toBe('done')
    expect(parentOf('BVa').status).toBe('error')
  })

  it('pickNextPart finalizes orphaned pending children of cancelled parents', async () => {
    // Defensive-finalizer path: a parent settled as cancelled while some
    // children are still pending (an inconsistent state the regular cancel
    // thunks shouldn't produce, but a defensive runner must survive).
    enqueueTwoPartSession('BVa', 1)
    const parentId = parentOf('BVa').downloadId
    store.dispatch(
      updateQueueItem({ downloadId: parentId, status: 'cancelled' }),
    )

    const executed: number[] = []
    createQueueRunner(
      async (p) => {
        executed.push(p.cid)
        return '/out/x.mp4'
      },
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    expect(executed).toEqual([])
    const parts = items().filter((i) => i.kind === 'part')
    expect(parts.every((p) => p.status === 'cancelled')).toBe(true)
  })

  it('an enqueue after start kicks an idle runner', async () => {
    const executed: number[] = []
    createQueueRunner(
      async (p) => {
        executed.push(p.cid)
        return '/out/x.mp4'
      },
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()
    expect(executed).toEqual([])

    enqueueTwoPartSession('BVa', 1)
    await settle()
    expect(executed).toEqual([1, 2])
  })

  it('a per-part cancel of the running part never cancels its siblings', async () => {
    // Regression (found in verification): cancelling one part used to
    // aggregate the PARENT to 'cancelling', which the runner reads as a
    // whole-session cancel — the pending sibling got finalized as
    // cancelled whenever the invoke reject raced ahead of the
    // download_cancelled event. The parent's 'cancelling' must only ever
    // come from the session-level cancel thunks.
    // Serial slot: keeps the sibling PENDING at cancel time — the exact
    // regression shape (a concurrently-running sibling trivially survives).
    setCap(1)
    enqueueTwoPartSession('BVa', 1)

    const executed: number[] = []
    let rejectFirst!: (e: Error) => void
    createQueueRunner(
      (p) => {
        if (p.cid === 1) {
          return new Promise<string>((_resolve, reject) => {
            rejectFirst = reject
          })
        }
        executed.push(p.cid)
        return Promise.resolve(`/out/${p.cid}.mp4`)
      },
      asRunnerStore,
      resolveNone,
    ).start()
    await tick()
    expect(items().find((i) => i.kind === 'part' && i.cid === 1)?.status).toBe(
      'running',
    )

    const firstId = items().find(
      (i) => i.kind === 'part' && i.cid === 1,
    )!.downloadId
    // Per-part cancel lands while part 1 is in flight; no
    // download_cancelled event is simulated (worst-case ordering).
    mockInvoke.mockResolvedValueOnce(true)
    // Cast: the thunk is typed against the app RootState; the minimal test
    // store accepts the same action shape.
    void store.dispatch(cancelDownload(firstId) as never)
    await tick()

    // The invoke reject arrives with only the raw cancel error.
    rejectFirst(new Error('ERR::CANCELLED'))
    await settle()

    expect(executed).toEqual([2])
    expect(items().find((i) => i.kind === 'part' && i.cid === 2)?.status).toBe(
      'done',
    )
  })

  it('stop() prevents further parts from starting', async () => {
    // Serial slot: under the default cap of 2 both parts claim in the
    // same kick, so part 2 would already be in flight.
    setCap(1)
    enqueueTwoPartSession('BVa', 1)
    const runner = createQueueRunner(
      async () => '/out/x.mp4',
      asRunnerStore,
      resolveNone,
    )
    runner.start()
    runner.stop()
    await settle()

    const parts = items().filter((i) => i.kind === 'part')
    // Part 1 may have completed (already in flight), but part 2 must never
    // start.
    expect(parts[1].status).toBe('pending')
    expect(parts[1].outputPath).toBeUndefined()
  })

  // --- Parallel slots (maxConcurrentDownloads) --------------------------

  it('runs up to the cap parts concurrently and drains the rest', async () => {
    setCap(2)
    enqueueParts(3)
    const started: number[] = []
    const gates = new Map<number, Gate>()
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    // Two slots claim in FIFO partIndex order; the third stays pending.
    expect(started).toEqual([1, 2])
    expect(items().find((i) => i.kind === 'part' && i.cid === 3)?.status).toBe(
      'pending',
    )

    gates.get(1)!.resolve()
    await settle()
    expect(started).toEqual([1, 2, 3]) // freed slot claims the next part

    gates.get(2)!.resolve()
    gates.get(3)!.resolve()
    await settle()
    expect(
      items().filter((i) => i.kind === 'part' && i.status === 'done').length,
    ).toBe(3)
  })

  it('starts each part exactly once (no double claim)', async () => {
    setCap(4)
    enqueueParts(3)
    const started: number[] = []
    const gates = new Map<number, Gate>()
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    // All three claim in one kick — none may repeat.
    expect(started).toEqual([1, 2, 3])
    expect(new Set(started).size).toBe(started.length)

    for (const gate of gates.values()) gate.resolve()
    await settle()
    expect(
      items().filter((i) => i.kind === 'part' && i.status === 'done').length,
    ).toBe(3)
  })

  it('growing the cap launches more parts immediately', async () => {
    setCap(1)
    enqueueParts(2)
    const started: number[] = []
    const gates = new Map<number, Gate>()
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()
    expect(started).toEqual([1])

    // The settings patch notifies the store → kick re-reads the cap.
    setCap(2)
    await settle()
    expect(started).toEqual([1, 2])

    for (const gate of gates.values()) gate.resolve()
    await settle()
  })

  it('shrinking waits for running parts (non-preemptive)', async () => {
    setCap(2)
    enqueueParts(3)
    const started: number[] = []
    const gates = new Map<number, Gate>()
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    setCap(1)
    await settle()
    expect(started).toEqual([1, 2]) // running parts are never preempted

    gates.get(1)!.resolve()
    await settle()
    // One slot freed but cap is 1 and part 2 still runs → no new claim.
    expect(started).toEqual([1, 2])

    gates.get(2)!.resolve()
    await settle()
    expect(started).toEqual([1, 2, 3]) // below cap again → part 3 starts

    gates.get(3)!.resolve()
    await settle()
    expect(
      items().filter((i) => i.kind === 'part' && i.status === 'done').length,
    ).toBe(3)
  })

  it('clamps out-of-range caps from hand-edited settings', async () => {
    setCap(7)
    enqueueParts(5)
    const started: number[] = []
    const gates = new Map<number, Gate>()
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()

    expect(started).toEqual([1, 2, 3, 4]) // clamped to 4, not 7

    for (const gate of gates.values()) gate.resolve()
    await settle()
  })

  it('cap changes while idle do not wedge the runner', async () => {
    setCap(1)
    setCap(4)
    setCap(1) // idle churn — the runner must stay responsive
    enqueueParts(2)
    const started: number[] = []
    const gates = new Map<number, Gate>()
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()
    expect(started).toEqual([1])

    gates.get(1)!.resolve()
    await settle()
    expect(started).toEqual([1, 2])

    gates.get(2)!.resolve()
    await settle()
  })

  it('parallel parent cancel does not error running siblings', async () => {
    setCap(2)
    enqueueParts(3)
    const started: number[] = []
    const gates = new Map<number, Gate>()
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolveNone,
    ).start()
    await settle()
    expect(started).toEqual([1, 2])

    // Cancel the parent mid-flight: the pending part finalizes to
    // cancelled, and the running rejects must NOT become errors.
    store.dispatch(cancelParentDownloads(parentOf('BVa').downloadId))
    gates.get(1)!.reject(new Error('ERR::CANCELLED'))
    gates.get(2)!.reject(new Error('ERR::CANCELLED'))
    await settle()

    const parts = items().filter((i) => i.kind === 'part')
    expect(parts.every((i) => i.status !== 'error')).toBe(true)
    expect(parts.filter((i) => i.status === 'cancelled').length).toBe(3)
  })

  it('resolves an unresolved target before executing and stores the payload on the part', async () => {
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 1, cid: null, title: 't', thumbnailUrl: null },
      ]) as never,
    )
    const resolved = {
      cid: 7,
      title: 'Resolved',
      thumbnailUrl: 'https://img/t.jpg',
      payload: payload(7),
    }
    const resolver = vi.fn(async () => resolved)
    const executed: DownloadPartPayload[] = []
    createQueueRunner(
      async (p) => {
        executed.push(p)
        return `/out/${p.cid}.mp4`
      },
      asRunnerStore,
      resolver,
    ).start()
    await settle()

    expect(resolver).toHaveBeenCalledWith({
      videoId: 'BVa',
      page: 1,
      cid: null,
    })
    expect(executed).toEqual([resolved.payload])
    const part = items().find((i) => i.kind === 'part')!
    expect(part.payload).toEqual(resolved.payload)
    expect(part.cid).toBe(7)
    expect(part.title).toBe('Resolved')
    expect(part.target).toBeUndefined()
    expect(part.status).toBe('done')
  })

  it('expands a whole-video target into its parts and runs them in order', async () => {
    await enqueueWholeVideo()
    const resolver = vi.fn<PartResolver>(async () => ({
      parts: [1, 2, 3].map(resolvedPart),
    }))
    const executed: number[] = []
    createQueueRunner(
      async (p) => {
        executed.push(p.cid)
        return `/out/${p.cid}.mp4`
      },
      asRunnerStore,
      resolver,
    ).start()
    await settle(12)

    expect(resolver).toHaveBeenCalledTimes(1)
    expect(resolver.mock.calls[0][0].page).toBeNull()
    expect(executed).toEqual([1, 2, 3])
    const parts = items().filter((i) => i.kind === 'part')
    expect(parts.map((p) => p.partIndex)).toEqual([1, 2, 3])
    expect(parts.every((p) => p.status === 'done')).toBe(true)
    expect(parts.every((p) => p.target === undefined)).toBe(true)
    expect(items().find((i) => i.kind === 'parent')?.status).toBe('done')
  })

  it('does not expand a whole-video target cancelled while resolving', async () => {
    await enqueueWholeVideo()
    const placeholder = items().find((i) => i.kind === 'part')
    if (!placeholder) throw new Error('no placeholder')
    let release!: (value: ResolvedPart | { parts: ResolvedPart[] }) => void
    const resolver = vi.fn<PartResolver>(
      () =>
        new Promise((resolve) => {
          release = resolve
        }),
    )
    const executor = vi.fn(
      async (p: DownloadPartPayload) => `/out/${p.cid}.mp4`,
    )
    createQueueRunner(executor, asRunnerStore, resolver).start()
    await vi.waitFor(() => expect(resolver).toHaveBeenCalledTimes(1))

    mockInvoke.mockResolvedValueOnce(false)
    await store.dispatch(cancelDownload(placeholder.downloadId) as never)
    expect(
      items().find((i) => i.downloadId === placeholder.downloadId)?.status,
    ).toBe('cancelled')

    release({ parts: [1, 2].map(resolvedPart) })
    await settle()

    expect(items().filter((i) => i.kind === 'part')).toHaveLength(1)
    expect(executor).not.toHaveBeenCalled()
    expect(
      items().find((i) => i.downloadId === placeholder.downloadId)?.status,
    ).toBe('cancelled')
  })

  it('drops pages already active in another session when expanding', async () => {
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 2, cid: null, title: 'B', thumbnailUrl: null },
      ]) as never,
    )
    await enqueueWholeVideo()
    const started: number[] = []
    const gates = new Map<number, Gate>()
    const resolver = vi.fn<PartResolver>(async (target) =>
      target.page === null
        ? { parts: [1, 2, 3].map(resolvedPart) }
        : { cid: 2, title: 'B', thumbnailUrl: null, payload: payload(2) },
    )
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolver,
    ).start()
    await settle()

    expect(resolver.mock.calls.map((call) => call[0].page)).toEqual([2, null])
    expect(started).toEqual([2, 1])
    const parent = items().find((i) => i.kind === 'parent' && i.title === 'A')
    if (!parent) throw new Error('no parent')
    const parts = items().filter((i) => i.parentId === parent.downloadId)
    expect(parts.map((p) => p.downloadId)).toEqual([
      `${parent.downloadId}-p1`,
      `${parent.downloadId}-p3`,
    ])
    expect(parts.map((p) => p.payload?.page)).toEqual([1, 3])
    expect(parts.map((p) => p.status)).toEqual(['running', 'pending'])

    gates.get(2)?.resolve()
    await vi.waitFor(() => expect(started).toEqual([2, 1, 3]))
  })

  it('cancels the placeholder without a toast when every part is already active', async () => {
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 1, cid: null, title: 'B', thumbnailUrl: null },
      ]) as never,
    )
    await enqueueWholeVideo()
    const started: number[] = []
    const part = resolvedPart(1)
    const resolver = vi.fn<PartResolver>(async (target) =>
      target.page === null ? { parts: [part] } : part,
    )
    createQueueRunner(
      gatedExecutor(started, new Map<number, Gate>()),
      asRunnerStore,
      resolver,
    ).start()
    await settle()

    expect(started).toEqual([1])
    const [active, placeholder] = items().filter((i) => i.kind === 'part')
    expect(active.status).toBe('running')
    expect(placeholder.status).toBe('cancelled')
    expect(placeholder.payload).toBeUndefined()
    expect(vi.mocked(toast.error)).not.toHaveBeenCalled()
  })

  it('marks the part error and continues with the next when the resolver rejects', async () => {
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 3, cid: null, title: 'A', thumbnailUrl: null },
        { videoId: 'BVb', page: 1, cid: null, title: 'B', thumbnailUrl: null },
      ]) as never,
    )
    const executed: number[] = []
    createQueueRunner(
      async (p) => {
        executed.push(p.cid)
        return `/out/${p.cid}.mp4`
      },
      asRunnerStore,
      async (target) => {
        if (target.videoId === 'BVa') throw new Error('ERR::VIDEO_NOT_FOUND')
        return { cid: 2, title: 'B', thumbnailUrl: null, payload: payload(2) }
      },
    ).start()
    await settle()

    const [first, second] = items().filter((i) => i.kind === 'part')
    expect(first.status).toBe('error')
    expect(first.errorMessage).toContain('ERR::VIDEO_NOT_FOUND')
    expect(
      vi.mocked(toast.error).mock.calls.at(-1)?.[1]?.description,
    ).toContain('"page":3')
    expect(mockNotifyInBackground).toHaveBeenCalledWith(
      true,
      'video.download_failed',
      expect.stringContaining('"page":3'),
    )
    expect(executed).toEqual([2])
    expect(second.status).toBe('done')
  })

  it('passes enabled=false to the OS notification when notifyOnError is off', async () => {
    store.dispatch(setSettings({ notifyOnError: false }))
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 1, cid: null, title: 'A', thumbnailUrl: null },
      ]) as never,
    )
    createQueueRunner(
      async () => {
        throw new Error('ERR::VIDEO_NOT_FOUND')
      },
      asRunnerStore,
      async () => ({
        cid: 1,
        title: 'A',
        thumbnailUrl: null,
        payload: payload(1),
      }),
    ).start()
    await settle()
    expect(mockNotifyInBackground).toHaveBeenCalledWith(
      false,
      'video.download_failed',
      expect.any(String),
    )
  })

  it('reports the expanded row (not the placeholder) when an expanded part fails', async () => {
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 1, cid: null, title: 'B', thumbnailUrl: null },
      ]) as never,
    )
    await enqueueWholeVideo()
    const resolver = vi.fn<PartResolver>(async (target) =>
      target.page === null
        ? { parts: [1, 2].map(resolvedPart) }
        : { cid: 1, title: 'B', thumbnailUrl: null, payload: payload(1) },
    )
    createQueueRunner(
      async () => {
        throw new Error('boom')
      },
      asRunnerStore,
      resolver,
    ).start()
    await settle()

    const descriptions = vi
      .mocked(toast.error)
      .mock.calls.map((call) => String(call[1]?.description))
    // Page 1 was already active elsewhere, so expansion made page 2 the
    // first payload — the toast must not show the placeholder's null page.
    expect(descriptions.some((d) => d.includes('"page":2'))).toBe(true)
    expect(descriptions.some((d) => d.includes('"page":0'))).toBe(false)
  })

  it('kicks immediately after expansion so the second slot fills before the first part completes', async () => {
    await enqueueWholeVideo()
    const started: number[] = []
    const gates = new Map<number, Gate>()
    const resolver = vi.fn<PartResolver>(async () => ({
      parts: [1, 2, 3].map(resolvedPart),
    }))
    setCap(2)
    createQueueRunner(
      gatedExecutor(started, gates),
      asRunnerStore,
      resolver,
    ).start()
    await settle()

    expect(started).toEqual([1, 2])
    gates.get(1)?.resolve()
    await vi.waitFor(() => expect(started).toEqual([1, 2, 3]))
  })

  it('does not execute a part cancelled while resolving', async () => {
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 1, cid: null, title: 't', thumbnailUrl: null },
      ]) as never,
    )
    const partId = items().find((i) => i.kind === 'part')!.downloadId
    const part = () => items().find((i) => i.downloadId === partId)!
    let release!: (value: ResolvedPart) => void
    const resolver = vi.fn<PartResolver>(
      () =>
        new Promise<ResolvedPart>((resolve) => {
          release = resolve
        }),
    )
    const executor = vi.fn(
      async (p: DownloadPartPayload) => `/out/${p.cid}.mp4`,
    )
    createQueueRunner(executor, asRunnerStore, resolver).start()
    await vi.waitFor(() => expect(resolver).toHaveBeenCalledTimes(1))
    expect(part().status).toBe('running')

    mockInvoke.mockResolvedValueOnce(false)
    await store.dispatch(cancelDownload(partId) as never)
    expect(part().status).toBe('cancelled')

    release({ cid: 7, title: 'R', thumbnailUrl: null, payload: payload(7) })
    await settle()

    expect(executor).not.toHaveBeenCalled()
    expect(part().status).toBe('cancelled')
  })

  it('stays cancelled when the cancel response arrives after the target resolves', async () => {
    store.dispatch(
      enqueueBatch([
        { videoId: 'BVa', page: 1, cid: null, title: 't', thumbnailUrl: null },
      ]) as never,
    )
    const partId = items().find((i) => i.kind === 'part')!.downloadId
    const part = () => items().find((i) => i.downloadId === partId)!
    let release!: (value: ResolvedPart) => void
    const resolver = vi.fn<PartResolver>(
      () =>
        new Promise<ResolvedPart>((resolve) => {
          release = resolve
        }),
    )
    const executor = vi.fn(
      async (p: DownloadPartPayload) => `/out/${p.cid}.mp4`,
    )
    let resolveCancel!: (value: boolean) => void
    mockInvoke.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        resolveCancel = resolve
      }),
    )
    createQueueRunner(executor, asRunnerStore, resolver).start()
    await vi.waitFor(() => expect(resolver).toHaveBeenCalledTimes(1))

    const cancelPromise = store.dispatch(cancelDownload(partId) as never)
    expect(part().status).toBe('cancelling')

    release({
      cid: 7,
      title: 'R',
      thumbnailUrl: null,
      payload: payload(7),
    })
    await settle()
    expect(executor).not.toHaveBeenCalled()
    expect(part().payload).toBeUndefined()

    resolveCancel(false)
    await cancelPromise
    expect(part().status).toBe('cancelled')
  })
})

describe('clampConcurrency', () => {
  // Direct export test: the runner suite reaches the clamp only through
  // numeric setSettings values — the absent/wrong-type fallbacks (a
  // hand-edited or pre-feature settings.json) and the floor are only
  // observable here. The badge in ConcurrencyLink shares this function,
  // so display and slot count stay in lockstep.
  it.each([
    [2, 2],
    [1, 1],
    [4, 4],
    [7, 4], // upper clamp
    [0, 1], // lower clamp
    [-5, 1],
    [3.7, 3], // fractional values floor, then clamp
    [1.9, 1],
    [undefined, 2], // absent (pre-feature settings.json)
    [null, 2],
    ['3', 2], // wrong type (hand-edited garbage)
    [NaN, 2],
    [Infinity, 2],
  ])('clampConcurrency(%p) -> %i', (raw, expected) => {
    expect(clampConcurrency(raw)).toBe(expected)
  })
})
