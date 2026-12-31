/**
 * queueSlice unit suite (issue #691 redesign).
 *
 * Dispatches against the REAL singleton store (established convention —
 * see useDownloadCompletionNotifications.test.tsx) and asserts on
 * `store.getState().queue`. The slice under test imports callCancelDownload /
 * callCancelAllDownloads, which route through the globally mocked invoke —
 * tests only need mockInvoke.mockResolvedValueOnce.
 */

import { store } from '@/app/store'
import { clearProgress, setProgress } from '@/shared/progress/progressSlice'
import { mockInvoke } from '@/test/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  cancelAllDownloads,
  cancelDownload,
  cancelParentDownloads,
  clearFinishedQueueItems,
  enqueueBatch,
  enqueuePlaylistSelection,
  enqueueSession,
  expandQueueParts,
  removeQueueItems,
  updateQueueItem,
  updateQueueStatus,
} from './queueSlice'
import type { ResolvedPart } from './runner'
import {
  selectHasActiveDownloads,
  selectHasCancellingDownloads,
} from './selectors'
import type { EnqueuePartSpec, QueueItemStatus } from './types'

function queue() {
  return store.getState().queue
}

function spec(partIndex: number, cid: number): EnqueuePartSpec {
  return {
    partIndex,
    cid,
    title: `P${partIndex}`,
    thumbnailUrl: null,
    expectedStages: { audioStage: true, mergeStage: true },
    payload: {
      videoId: 'BV1test',
      cid,
      filename: `P${partIndex}`,
      quality: null,
      audioQuality: null,
      durationSeconds: 60,
      thumbnailUrl: null,
      page: partIndex,
      epId: null,
      subtitle: null,
      danmaku: false,
    },
  }
}

/** Enqueues a session and returns its parent id. */
function seedSession(
  videoId: string,
  cids: number[],
  statuses?: QueueItemStatus[],
): string {
  store.dispatch(
    enqueueSession({
      videoId,
      videoTitle: `title-${videoId}`,
      parts: cids.map((cid, i) => spec(i + 1, cid)),
    }),
  )
  const parentId = queue().find(
    (i) => i.kind === 'parent' && i.videoId === videoId,
  )!.downloadId
  if (statuses) {
    statuses.forEach((status, i) => {
      store.dispatch(
        updateQueueItem({
          downloadId: `${parentId}-p${i + 1}`,
          status,
        }),
      )
    })
    store.dispatch(
      updateQueueItem({ downloadId: parentId, status: statuses[0] }),
    )
  }
  return parentId
}

/** Re-aggregates after raw updateQueueItem writes (no aggregate in that reducer). */
function aggregate(parentId: string) {
  const children = queue().filter((i) => i.parentId === parentId)
  const statuses = children.map((c) => c.status)
  let next: QueueItemStatus = 'pending'
  if (statuses.includes('error')) next = 'error'
  else if (statuses.includes('cancelling')) next = 'cancelling'
  else if (statuses.includes('running')) next = 'running'
  else if (statuses.includes('pending')) next = 'pending'
  else if (statuses.every((s) => s === 'done')) next = 'done'
  else if (statuses.includes('cancelled')) next = 'cancelled'
  store.dispatch(updateQueueItem({ downloadId: parentId, status: next }))
}

function batchItem(videoId: string, page: number) {
  return {
    videoId,
    page,
    cid: null,
    title: `title-${videoId}`,
    thumbnailUrl: null,
  }
}

const settings = {
  videoQuality: '64',
  audioQuality: null,
  subtitle: null,
  danmaku: null,
  outputDir: null,
  outputSubdir: '合集',
}

beforeEach(() => {
  const ids = store.getState().queue.map((i) => i.downloadId)
  if (ids.length > 0) store.dispatch(removeQueueItems(ids))
  store.dispatch(clearProgress())
  vi.clearAllMocks()
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('enqueueSession', () => {
  it('creates a pending parent and one pending child per part with snapshots', () => {
    const parentId = seedSession('BV1', [101, 102])
    const parent = queue().find((i) => i.downloadId === parentId)!
    expect(parent.kind).toBe('parent')
    expect(parent.videoId).toBe('BV1')
    expect(parent.title).toBe('title-BV1')
    expect(parent.status).toBe('pending')

    const children = queue().filter((i) => i.parentId === parentId)
    expect(children).toHaveLength(2)
    expect(children[0]).toMatchObject({
      kind: 'part',
      cid: 101,
      partIndex: 1,
      status: 'pending',
    })
    // downloadId format is load-bearing (progress internalIds): `{parentId}-p{n}`.
    expect(children[1].downloadId).toBe(`${parentId}-p2`)
    // Payload/expectedStages snapshots carried on the item.
    expect(children[0].payload?.cid).toBe(101)
    expect(children[0].expectedStages).toEqual({
      audioStage: true,
      mergeStage: true,
    })
    // FIFO key shared by the whole session.
    expect(children.every((c) => c.enqueuedAtMs === parent.enqueuedAtMs)).toBe(
      true,
    )
  })

  it('no-ops on an empty part list', () => {
    const before = queue().length
    store.dispatch(
      enqueueSession({ videoId: 'BV1', videoTitle: 't', parts: [] }),
    )
    expect(queue()).toHaveLength(before)
  })

  it('replaces a pending unresolved target in place when page matches', async () => {
    await store.dispatch(enqueueBatch([batchItem('BVa', 2)]))
    const batchPart = queue().find((i) => i.kind === 'part')!
    await store.dispatch(
      enqueueSession({
        videoId: 'BVa',
        videoTitle: 'v',
        parts: [spec(2, 202)],
      }),
    )
    expect(queue().filter((i) => i.kind === 'parent')).toHaveLength(1)
    const replaced = queue().find((i) => i.downloadId === batchPart.downloadId)!
    expect(replaced).toMatchObject({
      cid: 202,
      status: 'pending',
      payload: { cid: 202, page: 2 },
    })
    expect(replaced.target).toBeUndefined()
  })

  it('replaces a pending unresolved target carrying a known cid', async () => {
    await store.dispatch(
      enqueueBatch([
        { videoId: 'BVb', page: 4, cid: 42, title: 'B', thumbnailUrl: null },
      ]),
    )
    const batchPart = queue().find((i) => i.kind === 'part')!
    await store.dispatch(
      enqueueSession({
        videoId: 'BVb',
        videoTitle: 'v',
        parts: [spec(4, 42)],
      }),
    )
    expect(queue().filter((i) => i.kind === 'parent')).toHaveLength(1)
    expect(
      queue().find((i) => i.downloadId === batchPart.downloadId)?.payload?.cid,
    ).toBe(42)
  })

  it('appends a new session when the unresolved target is a different page', async () => {
    await store.dispatch(enqueueBatch([batchItem('BVc', 1)]))
    await store.dispatch(
      enqueueSession({
        videoId: 'BVc',
        videoTitle: 'v',
        parts: [spec(2, 202)],
      }),
    )
    expect(queue().filter((i) => i.kind === 'parent')).toHaveLength(2)
  })
})

describe('updateQueueStatus stale-event guards', () => {
  it('rejects downgrade of protected statuses to running/pending', () => {
    const parentId = seedSession('BV1', [101])
    const childId = `${parentId}-p1`
    store.dispatch(updateQueueStatus({ downloadId: childId, status: 'done' }))
    store.dispatch(
      updateQueueStatus({ downloadId: childId, status: 'running' }),
    )
    expect(queue().find((i) => i.downloadId === childId)?.status).toBe('done')
  })

  it('keeps cancelled over a late done', () => {
    const parentId = seedSession('BV1', [101])
    const childId = `${parentId}-p1`
    store.dispatch(
      updateQueueStatus({ downloadId: childId, status: 'cancelled' }),
    )
    store.dispatch(updateQueueStatus({ downloadId: childId, status: 'done' }))
    expect(queue().find((i) => i.downloadId === childId)?.status).toBe(
      'cancelled',
    )
  })

  it('stamps startedAtMs on running transition and completedAtMs on settle', () => {
    const parentId = seedSession('BV1', [101])
    const childId = `${parentId}-p1`
    store.dispatch(
      updateQueueStatus({ downloadId: childId, status: 'running' }),
    )
    let parent = queue().find((i) => i.downloadId === parentId)!
    expect(parent.startedAtMs).toBeGreaterThan(0)
    expect(parent.completedAtMs).toBeUndefined()

    store.dispatch(updateQueueStatus({ downloadId: childId, status: 'done' }))
    parent = queue().find((i) => i.downloadId === parentId)!
    expect(parent.completedAtMs).toBeGreaterThan(0)
  })
})

describe('cancelDownload', () => {
  it('finalizes a pending child immediately (no backend token)', async () => {
    const parentId = seedSession('BV1', [101, 102])
    const childId = `${parentId}-p1`
    mockInvoke.mockResolvedValueOnce(false)
    await store.dispatch(cancelDownload(childId))
    expect(queue().find((i) => i.downloadId === childId)?.status).toBe(
      'cancelled',
    )
    // Sibling untouched.
    expect(queue().find((i) => i.downloadId === `${parentId}-p2`)?.status).toBe(
      'pending',
    )
  })

  it('treats a running download that raced to completion as done', async () => {
    const parentId = seedSession('BV1', [101])
    const childId = `${parentId}-p1`
    store.dispatch(
      updateQueueStatus({ downloadId: childId, status: 'running' }),
    )
    mockInvoke.mockResolvedValueOnce(false) // wasCancelled=false: raced to done
    await store.dispatch(cancelDownload(childId))
    expect(queue().find((i) => i.downloadId === childId)?.status).toBe('done')
  })

  it('finalizes a resolving part without payload as cancelled', async () => {
    await store.dispatch(enqueueBatch([batchItem('BVa', 1)]))
    const part = queue().find((i) => i.kind === 'part')!
    store.dispatch(
      updateQueueStatus({ downloadId: part.downloadId, status: 'running' }),
    )
    mockInvoke.mockResolvedValueOnce(false)
    await store.dispatch(cancelDownload(part.downloadId))
    const cancelled = queue().find((i) => i.downloadId === part.downloadId)
    expect(cancelled?.status).toBe('cancelled')
    expect(cancelled?.payload).toBeUndefined()
    expect(queue().find((i) => i.downloadId === part.parentId)?.status).toBe(
      'cancelled',
    )
  })
})

describe('aggregate: per-part cancel must not cascade to the session', () => {
  it('keeps the parent out of cancelling while only a child is cancelling', async () => {
    // Regression (found in verification): a cancelling child used to
    // aggregate the parent to 'cancelling', which the runner interprets as
    // a whole-session cancel and finalizes the pending siblings.
    const parentId = seedSession('BV1', [101, 102])
    const firstId = `${parentId}-p1`
    const secondId = `${parentId}-p2`
    store.dispatch(
      updateQueueStatus({ downloadId: firstId, status: 'running' }),
    )
    mockInvoke.mockResolvedValueOnce(true)
    void store.dispatch(cancelDownload(firstId))
    // pending reducer has run: child cancelling, parent must NOT be
    // (the session still has a pending sibling, so it aggregates pending).
    const parent = queue().find((i) => i.downloadId === parentId)!
    expect(parent.status).toBe('pending')
    expect(queue().find((i) => i.downloadId === firstId)?.status).toBe(
      'cancelling',
    )

    // Backend confirms via the event: the sibling survives untouched.
    store.dispatch(
      updateQueueStatus({ downloadId: firstId, status: 'cancelled' }),
    )
    expect(queue().find((i) => i.downloadId === secondId)?.status).toBe(
      'pending',
    )
    expect(queue().find((i) => i.downloadId === parentId)?.status).toBe(
      'pending',
    )
  })

  it('keeps a session-level cancelling parent stable until the thunk finalizes', async () => {
    const parentId = seedSession('BV1', [101, 102])
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p1`, status: 'running' }),
    )
    mockInvoke.mockResolvedValueOnce(1)
    void store.dispatch(cancelParentDownloads(parentId))
    // Child events arriving before fulfillment must not resurrect the
    // parent as pending.
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p1`, status: 'cancelled' }),
    )
    expect(queue().find((i) => i.downloadId === parentId)?.status).toBe(
      'cancelling',
    )
  })
})

describe('aggregate: mixed-status children', () => {
  it('error outranks a pending sibling and stamps completion only once the session settles', () => {
    const parentId = seedSession('BV1', [101, 102])
    store.dispatch(
      updateQueueStatus({
        downloadId: `${parentId}-p1`,
        status: 'error',
        errorMessage: 'x',
      }),
    )
    let parent = queue().find((i) => i.downloadId === parentId)!
    expect(parent.status).toBe('error')
    // The sibling is still queued: stamping here would freeze the elapsed
    // timer at the first failure for the rest of the session.
    expect(parent.completedAtMs).toBeUndefined()

    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p2`, status: 'done' }),
    )
    parent = queue().find((i) => i.downloadId === parentId)!
    expect(parent.status).toBe('error')
    expect(parent.completedAtMs).toBeGreaterThan(0)
  })
})

describe('enqueueSession accumulation', () => {
  it('keeps settled same-video sessions — clearing is manual only', async () => {
    // Verification decision: /downloads' Finished section accumulates for
    // the app's lifetime; enqueue must not silently remove old runs.
    const settled = seedSession('BV1', [1], ['done'])
    await store.dispatch(
      enqueueSession({ videoId: 'BV1', videoTitle: 'v1', parts: [spec(2, 2)] }),
    )
    expect(store.getState().queue.some((i) => i.parentId === settled)).toBe(
      true,
    )
    expect(
      store.getState().queue.filter((i) => i.kind === 'parent'),
    ).toHaveLength(2)
  })
})

describe('enqueuePlaylistSelection', () => {
  it('groups parts under one parent per video in list order', async () => {
    const result = await store
      .dispatch(
        enqueuePlaylistSelection({
          videos: [
            {
              videoId: 'BV1',
              title: 'v1',
              thumbnailUrl: null,
              parts: [
                { page: 2, title: 'P2' },
                { page: 1, title: 'P1' },
              ],
            },
            {
              videoId: 'BV2',
              title: 'v2',
              thumbnailUrl: null,
              parts: [{ page: 1 }],
            },
          ],
          settings,
        }),
      )
      .unwrap()
    expect(result).toEqual({
      addedVideos: 2,
      addedFiles: 3,
      skipped: 0,
      wholeVideos: 0,
    })
    const parents = queue().filter((i) => i.kind === 'parent')
    expect(parents.map((p) => p.videoId)).toEqual(['BV1', 'BV2'])
    const bv1Parts = queue().filter((i) => i.parentId === parents[0].downloadId)
    expect(bv1Parts.map((p) => p.partIndex)).toEqual([1, 2])
    expect(bv1Parts.map((p) => p.title)).toEqual(['P1', 'P2'])
    expect(bv1Parts[1].title).toBe('P2')
    expect(bv1Parts[0].target).toEqual({
      videoId: 'BV1',
      page: 1,
      cid: null,
      settings,
    })
    expect(
      queue().filter((i) => i.parentId === parents[1].downloadId)[0].title,
    ).toBe('v2')
  })

  it('skips parts already pending or running', async () => {
    await store.dispatch(
      enqueuePlaylistSelection({
        videos: [
          {
            videoId: 'BV1',
            title: 'v1',
            thumbnailUrl: null,
            parts: [{ page: 1 }],
          },
        ],
        settings,
      }),
    )
    const second = await store
      .dispatch(
        enqueuePlaylistSelection({
          videos: [
            {
              videoId: 'BV1',
              title: 'v1',
              thumbnailUrl: null,
              parts: [{ page: 1 }, { page: 2 }],
            },
          ],
          settings,
        }),
      )
      .unwrap()
    expect(second).toEqual({
      addedVideos: 1,
      addedFiles: 1,
      skipped: 1,
      wholeVideos: 0,
    })
    expect(
      queue().filter((i) => i.kind === 'part' && i.videoId === 'BV1'),
    ).toHaveLength(2)
  })

  it('dedups duplicate parts inside a single selection payload', async () => {
    const result = await store
      .dispatch(
        enqueuePlaylistSelection({
          videos: [
            {
              videoId: 'BV1',
              title: 'v1',
              thumbnailUrl: null,
              parts: [
                { page: 1, title: 'P1' },
                { page: 1, title: 'P1 again' },
              ],
            },
          ],
          settings,
        }),
      )
      .unwrap()
    expect(result).toEqual({
      addedVideos: 1,
      addedFiles: 1,
      skipped: 1,
      wholeVideos: 0,
    })
    const parts = queue().filter(
      (i) => i.kind === 'part' && i.videoId === 'BV1',
    )
    expect(parts).toHaveLength(1)
    expect(parts[0].title).toBe('P1')
  })

  it('skips parts already active in a seeded session', async () => {
    seedSession('BV1', [11])
    const result = await store
      .dispatch(
        enqueuePlaylistSelection({
          videos: [
            {
              videoId: 'BV1',
              title: 'v1',
              thumbnailUrl: null,
              parts: [{ page: 1 }, { page: 2 }],
            },
          ],
          settings,
        }),
      )
      .unwrap()
    expect(result).toEqual({
      addedVideos: 1,
      addedFiles: 1,
      skipped: 1,
      wholeVideos: 0,
    })
    expect(
      queue().filter((i) => i.kind === 'part' && i.videoId === 'BV1'),
    ).toHaveLength(2)
  })

  it('creates no parent when every picked part is already active', async () => {
    await store.dispatch(
      enqueuePlaylistSelection({
        videos: [
          {
            videoId: 'BV1',
            title: 'v1',
            thumbnailUrl: null,
            parts: [{ page: 1 }],
          },
        ],
        settings,
      }),
    )
    const parentsBefore = queue().filter((i) => i.kind === 'parent').length
    const again = await store
      .dispatch(
        enqueuePlaylistSelection({
          videos: [
            {
              videoId: 'BV1',
              title: 'v1',
              thumbnailUrl: null,
              parts: [{ page: 1 }],
            },
          ],
          settings,
        }),
      )
      .unwrap()
    expect(again).toEqual({
      addedVideos: 0,
      addedFiles: 0,
      skipped: 1,
      wholeVideos: 0,
    })
    expect(queue().filter((i) => i.kind === 'parent')).toHaveLength(
      parentsBefore,
    )
  })

  it('queues a whole video as one placeholder and skips a duplicate', async () => {
    const whole = {
      videoId: 'BV3',
      title: 'v3',
      thumbnailUrl: null,
      parts: null,
    }
    const first = await store
      .dispatch(enqueuePlaylistSelection({ videos: [whole], settings }))
      .unwrap()
    expect(first).toEqual({
      addedVideos: 1,
      addedFiles: 1,
      skipped: 0,
      wholeVideos: 1,
    })
    const parent = queue().find(
      (i) => i.kind === 'parent' && i.videoId === 'BV3',
    )
    if (!parent) throw new Error('no parent')
    const placeholder = queue().find((i) => i.parentId === parent.downloadId)
    if (!placeholder) throw new Error('no placeholder')
    expect(placeholder.downloadId).toBe(`${parent.downloadId}-p1`)
    expect(placeholder.title).toBe('v3')
    expect(placeholder.target).toEqual({
      videoId: 'BV3',
      page: null,
      cid: null,
      settings,
    })

    const second = await store
      .dispatch(enqueuePlaylistSelection({ videos: [whole], settings }))
      .unwrap()
    expect(second).toEqual({
      addedVideos: 0,
      addedFiles: 0,
      skipped: 1,
      wholeVideos: 0,
    })
    expect(queue().filter((i) => i.videoId === 'BV3')).toHaveLength(2)
  })

  it('skips pages that an active whole-video target already covers', async () => {
    await store.dispatch(
      enqueuePlaylistSelection({
        videos: [
          { videoId: 'BV4', title: 'v4', thumbnailUrl: null, parts: null },
        ],
        settings,
      }),
    )
    const result = await store
      .dispatch(
        enqueuePlaylistSelection({
          videos: [
            {
              videoId: 'BV4',
              title: 'v4',
              thumbnailUrl: null,
              parts: [{ page: 1 }, { page: 2 }],
            },
          ],
          settings,
        }),
      )
      .unwrap()
    expect(result).toEqual({
      addedVideos: 0,
      addedFiles: 0,
      skipped: 2,
      wholeVideos: 0,
    })
  })
})

describe('expandQueueParts', () => {
  const resolved = (page: number): ResolvedPart => ({
    cid: page * 100,
    title: `P${page}`,
    thumbnailUrl: null,
    payload: {
      videoId: 'BV5',
      cid: page * 100,
      filename: `P${page}`,
      quality: null,
      audioQuality: null,
      durationSeconds: 60,
      thumbnailUrl: null,
      page,
      epId: null,
      subtitle: null,
      danmaku: false,
      outputSubdir: '合集',
    },
  })

  it('turns the placeholder into the first part and inserts the rest as pending siblings', async () => {
    await store.dispatch(
      enqueuePlaylistSelection({
        videos: [
          { videoId: 'BV5', title: 'v5', thumbnailUrl: null, parts: null },
        ],
        settings,
      }),
    )
    const placeholder = queue().find((i) => i.kind === 'part')
    if (!placeholder) throw new Error('no placeholder')
    const parentId = placeholder.parentId

    store.dispatch(
      expandQueueParts({
        downloadId: placeholder.downloadId,
        parts: [resolved(1), resolved(2), resolved(3)],
      }),
    )

    const parts = queue().filter((i) => i.kind === 'part')
    expect(parts.map((p) => p.downloadId)).toEqual([
      `${parentId}-p1`,
      `${parentId}-p2`,
      `${parentId}-p3`,
    ])
    expect(parts.map((p) => p.partIndex)).toEqual([1, 2, 3])
    expect(parts.map((p) => p.title)).toEqual(['P1', 'P2', 'P3'])
    expect(parts.map((p) => p.status)).toEqual([
      'pending',
      'pending',
      'pending',
    ])
    expect(parts.every((p) => p.target === undefined)).toBe(true)
    expect(parts[2].payload?.outputSubdir).toBe('合集')
  })

  it('ignores an unknown download id', async () => {
    await store.dispatch(
      enqueuePlaylistSelection({
        videos: [
          { videoId: 'BV5', title: 'v5', thumbnailUrl: null, parts: null },
        ],
        settings,
      }),
    )
    const before = queue().length

    store.dispatch(
      expandQueueParts({ downloadId: 'missing', parts: [resolved(1)] }),
    )

    expect(queue().length).toBe(before)
  })
})

describe('enqueueBatch', () => {
  it('creates one parent and one target part per item in list order', async () => {
    const items = [
      batchItem('BVa', 1),
      batchItem('BVb', 2),
      batchItem('BVc', 3),
    ]
    await store.dispatch(enqueueBatch(items))
    const parents = queue().filter((i) => i.kind === 'parent')
    expect(parents.map((p) => p.videoId)).toEqual(items.map((i) => i.videoId))
    expect(queue()).toHaveLength(items.length * 2)
    parents.forEach((parent, i) => {
      const part = queue().find((p) => p.parentId === parent.downloadId)!
      expect(parent).toMatchObject({
        title: items[i].title,
        thumbnailUrl: null,
        status: 'pending',
      })
      expect(part).toMatchObject({
        kind: 'part',
        downloadId: `${parent.downloadId}-p1`,
        videoId: items[i].videoId,
        title: items[i].title,
        thumbnailUrl: null,
        partIndex: 1,
        status: 'pending',
        expectedStages: { audioStage: true, mergeStage: true },
        target: { videoId: items[i].videoId, page: items[i].page, cid: null },
        enqueuedAtMs: parent.enqueuedAtMs,
      })
      expect(part.payload).toBeUndefined()
      expect(part.cid).toBeUndefined()
    })
  })

  it('keeps a known cid on the target only', async () => {
    await store.dispatch(
      enqueueBatch([
        {
          videoId: 'BVw',
          page: 4,
          cid: 42,
          title: 'W',
          thumbnailUrl: null,
        },
      ]),
    )
    const part = queue().find((i) => i.kind === 'part')!
    expect(part.target).toEqual({ videoId: 'BVw', page: 4, cid: 42 })
    expect(part.cid).toBeUndefined()
  })

  it('skips items whose videoId+page is already active', async () => {
    await store.dispatch(
      enqueueSession({
        videoId: 'BVa',
        videoTitle: 't',
        parts: [spec(2, 102)],
      }),
    )
    const { added, skipped } = await store
      .dispatch(enqueueBatch([batchItem('BVa', 2), batchItem('BVa', 1)]))
      .unwrap()
    expect({ added, skipped }).toEqual({ added: 1, skipped: 1 })
    const targets = queue().filter((i) => i.kind === 'part' && i.target)
    expect(targets.map((i) => i.target)).toEqual([
      { videoId: 'BVa', page: 1, cid: null },
    ])
  })

  it.each(['pending', 'running', 'cancelling'] as const)(
    'skips an unresolved target that is already %s',
    async (status) => {
      await store.dispatch(enqueueBatch([batchItem('BVb', 3)]))
      const part = queue().find((i) => i.kind === 'part')!
      store.dispatch(updateQueueStatus({ downloadId: part.downloadId, status }))
      const { added, skipped } = await store
        .dispatch(enqueueBatch([batchItem('BVb', 3)]))
        .unwrap()
      expect({ added, skipped }).toEqual({ added: 0, skipped: 1 })
      expect(queue().filter((i) => i.kind === 'parent')).toHaveLength(1)
    },
  )

  it('skips a concrete page when a whole-video placeholder target is active', async () => {
    await store.dispatch(enqueueBatch([{ ...batchItem('BVa', 1), page: null }]))
    const part = queue().find((i) => i.kind === 'part')!
    expect(part.target?.page).toBeNull()
    const { added, skipped } = await store
      .dispatch(enqueueBatch([batchItem('BVa', 1)]))
      .unwrap()
    expect({ added, skipped }).toEqual({ added: 0, skipped: 1 })
    expect(queue().filter((i) => i.kind === 'parent')).toHaveLength(1)
  })

  it('requeues page 1 when the whole-video placeholder is settled', async () => {
    await store.dispatch(enqueueBatch([{ ...batchItem('BVa', 1), page: null }]))
    const part = queue().find((i) => i.kind === 'part')!
    store.dispatch(
      updateQueueStatus({ downloadId: part.downloadId, status: 'done' }),
    )
    const { added, skipped } = await store
      .dispatch(enqueueBatch([batchItem('BVa', 1)]))
      .unwrap()
    expect({ added, skipped }).toEqual({ added: 1, skipped: 0 })
  })

  it('dedups within the batch and reports counts', async () => {
    const { added, skipped } = await store
      .dispatch(
        enqueueBatch([
          batchItem('BVa', 1),
          batchItem('BVa', 1),
          batchItem('BVb', 1),
        ]),
      )
      .unwrap()
    expect({ added, skipped }).toEqual({ added: 2, skipped: 1 })
    const parents = queue().filter((i) => i.kind === 'parent')
    expect(parents.map((p) => p.videoId)).toEqual(['BVa', 'BVb'])
  })

  it.each(['done', 'error', 'cancelled'] as const)(
    'does not skip a matching item when the existing part is %s',
    async (status) => {
      seedSession('BVa', [1], [status])
      await store.dispatch(enqueueBatch([batchItem('BVb', 2)]))
      const targetPart = queue().find((i) => i.kind === 'part' && i.target)!
      store.dispatch(
        updateQueueStatus({ downloadId: targetPart.downloadId, status }),
      )
      const { added, skipped } = await store
        .dispatch(enqueueBatch([batchItem('BVa', 1), batchItem('BVb', 2)]))
        .unwrap()
      expect({ added, skipped }).toEqual({ added: 2, skipped: 0 })
    },
  )
})

describe('completedAtMs stamping', () => {
  it('stamps cancelled sessions too — the elapsed timer must freeze at cancel', async () => {
    // Regression (verification): a cancelled session left completedAtMs
    // unset, so /downloads recomputed elapsed from Date.now() on every
    // unrelated re-render and the timer kept counting.
    const parentId = seedSession('BV1', [101, 102])
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p1`, status: 'running' }),
    )
    mockInvoke.mockResolvedValueOnce(1)
    await store.dispatch(cancelParentDownloads(parentId))

    const parent = queue().find((i) => i.downloadId === parentId)!
    expect(parent.status).toBe('cancelled')
    expect(parent.completedAtMs).toBeGreaterThan(0)
    expect(parent.completedAtMs).toBeGreaterThanOrEqual(parent.startedAtMs ?? 0)
  })
})

describe('cancelParentDownloads', () => {
  it('cancels only the parent subtree, leaving other sessions intact', async () => {
    const parentIdA = seedSession('BVa', [1, 2])
    const parentIdB = seedSession('BVb', [3, 4])
    // A's first part is running when the parent cancel lands.
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentIdA}-p1`, status: 'running' }),
    )
    mockInvoke.mockResolvedValueOnce(1)

    await store.dispatch(cancelParentDownloads(parentIdA))

    const statusesA = queue()
      .filter((i) => i.parentId === parentIdA || i.downloadId === parentIdA)
      .map((i) => i.status)
    expect(statusesA.every((s) => s === 'cancelled')).toBe(true)

    const statusesB = queue()
      .filter((i) => i.parentId === parentIdB || i.downloadId === parentIdB)
      .map((i) => i.status)
    expect(statusesB.every((s) => s === 'pending')).toBe(true)
  })
})

describe('cancelAllDownloads', () => {
  it('finalizes every cancelling item on fulfillment', async () => {
    const parentId = seedSession('BV1', [101, 102])
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p1`, status: 'running' }),
    )
    mockInvoke.mockResolvedValueOnce(1)
    await store.dispatch(cancelAllDownloads())
    const statuses = queue().map((i) => i.status)
    expect(statuses.every((s) => s === 'cancelled')).toBe(true)
  })
})

describe('clearFinishedQueueItems', () => {
  it('removes settled sessions with children and their progress entries', async () => {
    const parentId = seedSession('BV1', [101, 102])
    const childId1 = `${parentId}-p1`
    const childId2 = `${parentId}-p2`
    // Both parts terminal.
    store.dispatch(updateQueueStatus({ downloadId: childId1, status: 'done' }))
    store.dispatch(
      updateQueueStatus({
        downloadId: childId2,
        status: 'error',
        errorMessage: 'x',
      }),
    )
    aggregate(parentId)
    // Progress entries exist for the finished part.
    store.dispatch(
      setProgress({
        downloadId: childId1,
        stage: 'complete',
        percentage: 100,
        transferRate: 0,
        isComplete: true,
      } as never),
    )
    expect(store.getState().progress.length).toBeGreaterThan(0)

    await store.dispatch(clearFinishedQueueItems())
    expect(queue().filter((i) => i.parentId === parentId)).toHaveLength(0)
    expect(queue().find((i) => i.downloadId === parentId)).toBeUndefined()
    expect(store.getState().progress).toHaveLength(0)
  })

  it('keeps sessions with an active part', async () => {
    const parentId = seedSession('BV1', [101, 102])
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p1`, status: 'done' }),
    )
    await store.dispatch(clearFinishedQueueItems())
    expect(queue().some((i) => i.parentId === parentId)).toBe(true)
  })
})

describe('selectors regressions', () => {
  it('selectHasActiveDownloads and selectHasCancellingDownloads', () => {
    const parentId = seedSession('BV1', [101])
    expect(selectHasActiveDownloads(store.getState())).toBe(true)
    expect(selectHasCancellingDownloads(store.getState())).toBe(false)
    store.dispatch(
      updateQueueStatus({ downloadId: `${parentId}-p1`, status: 'cancelling' }),
    )
    expect(selectHasCancellingDownloads(store.getState())).toBe(true)
  })
})
