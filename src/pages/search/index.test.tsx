import { store } from '@/app/store'
import { setInitiated } from '@/features/init'
import { setSettings } from '@/features/settings/settingsSlice'
import { setUser } from '@/features/user/userSlice'
import { setVideo } from '@/features/video'
import { initPartInputs, setInput } from '@/features/video/model/inputSlice'
import type { Video, VideoPart } from '@/features/video/types'
import SearchContent from '@/pages/search'
import { renderWithProviders } from '@/test/test-utils'
import { openUrl } from '@tauri-apps/plugin-opener'
import { act, screen, within } from '@testing-library/react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { scrollToIndex, mountInitial } = vi.hoisted(() => ({
  scrollToIndex: vi.fn(),
  mountInitial: [] as unknown[],
}))

vi.mock('react-virtuoso', async () => {
  // Why dynamic import: vi.mock factories are hoisted above module imports,
  // so React cannot be referenced from a static import here.
  const React = await import('react')
  return {
    Virtuoso: React.forwardRef(function Virtuoso(
      {
        data,
        itemContent,
        initialTopMostItemIndex,
      }: {
        data: unknown[]
        itemContent: (index: number, item: unknown) => React.ReactNode
        initialTopMostItemIndex?: unknown
      },
      ref: React.Ref<{ scrollToIndex: typeof scrollToIndex }>,
    ) {
      // Why: initialTopMostItemIndex only applies when Virtuoso mounts, so
      // record the first render's prop and ignore later rerenders.
      const recorded = React.useRef(false)
      if (!recorded.current) {
        recorded.current = true
        mountInitial.push(initialTopMostItemIndex)
      }
      React.useImperativeHandle(ref, () => ({ scrollToIndex }))
      return (
        <div>
          {data.map((item, index) => (
            <div key={index}>{itemContent(index, item)}</div>
          ))}
        </div>
      )
    }),
  }
})

// Leaf UI components are covered by their own F4 tests; here they are stubbed
// so this file locks the page's wiring (store → layout → leaves) only.
vi.mock('@/features/video/ui/VideoForm1', () => ({
  default: () => <div data-testid="video-form1" />,
}))
vi.mock('@/features/video/ui/DownloadButton', () => ({
  default: () => <div data-testid="download-button" />,
}))
vi.mock('@/features/video/ui/VideoPartCard', () => ({
  default: ({
    page,
    isDuplicate,
    onThumbnailClick,
  }: {
    page: number
    isDuplicate: boolean
    onThumbnailClick: () => void
  }) => (
    <div data-testid="video-part-card" data-duplicate={isDuplicate}>
      part {page}
      <button onClick={onThumbnailClick}>open-preview</button>
    </div>
  ),
}))
// The shared preview dialog is a leaf covered by its own tests; the
// stub echoes the props the page wires (target entry, hidden download,
// close) so the composition stays observable here.
vi.mock('@/features/video-search/ui/VideoPreviewDialog', () => ({
  VideoPreviewDialog: ({
    entry,
    onClose,
    showDownload,
  }: {
    entry: { bvid: string; title: string; page?: number } | null
    onClose: () => void
    showDownload?: boolean
  }) =>
    entry ? (
      <div data-testid="preview-dialog">
        {entry.bvid}|{entry.title}|p{entry.page}
        {showDownload === false ? '|no-download' : ''}
        <button onClick={onClose}>close-preview</button>
      </div>
    ) : null,
}))
vi.mock('@/features/video/ui/VideoPartCardSkeleton', () => ({
  default: () => <div data-testid="part-skeleton" />,
}))
vi.mock('@/features/login', () => ({
  QRCodeLoginDialog: () => <div data-testid="qr-login-dialog" />,
  QRCodeDisplay: () => <div data-testid="qr-code-display" />,
}))
vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

const initialInput = {
  url: '',
  partInputs: [],
  pendingDownload: null,
  batchSettings: {
    videoQuality: null,
    audioQuality: null,
    subtitle: null,
    danmaku: null,
  },
}

/** Part count that exceeds one former page (10) in list-level tests. */
const MANY_PARTS = 12

function expectedLocation(index: number, offset = -20) {
  return { index, align: 'start', behavior: 'smooth', offset }
}

function makePart(index: number): VideoPart {
  return {
    part: `Part ${index + 1}`,
    defaultTitle: `Test Video Part ${index + 1}`,
    page: index + 1,
    cid: 1000 + index,
    duration: 60,
    videoQualities: [],
    audioQualities: [],
    thumbnail: { url: '' },
    subtitles: [],
  }
}

function makeVideo(partCount: number): Video {
  return {
    title: 'Test Video',
    bvid: 'BV1test',
    parts: Array.from({ length: partCount }, (_, i) => makePart(i)),
    isLimitedQuality: false,
    contentType: 'video',
  }
}

/** Seeds the store with a fetched video and its part inputs. */
function seedVideo(partCount: number, overrides: Partial<Video> = {}) {
  const video: Video = { ...makeVideo(partCount), ...overrides }
  store.dispatch(setVideo(video))
  store.dispatch(
    initPartInputs(
      video.parts.map((p) => ({
        cid: p.cid,
        page: p.page,
        title: p.part,
        videoQuality: '',
        audioQuality: '',
        selected: false,
        duration: p.duration,
      })),
    ),
  )
}

/** Route table with markers so the /init redirect is observable. */
function RedirectHarness() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/search" replace />} />
      <Route path="/search" element={<SearchContent />} />
      <Route path="/init" element={<div>init-route</div>} />
    </Routes>
  )
}

/** /search route with an echo of the search string so URL rewrites are observable. */
function HomeWithSearchEcho() {
  const { search } = useLocation()
  return (
    <Routes>
      <Route
        path="/search"
        element={
          <>
            <SearchContent />
            <div data-testid="search-echo">{search}</div>
          </>
        }
      />
    </Routes>
  )
}

describe('SearchContent', () => {
  beforeEach(() => {
    // The store is a singleton shared across tests in this file; reset the
    // slices the page reads so each test seeds only what it asserts on.
    vi.clearAllMocks()
    mountInitial.length = 0
    store.dispatch(setInitiated(true))
    store.dispatch(
      setUser({
        code: 0,
        message: '',
        ttl: 0,
        data: {
          uname: '',
          isLogin: false,
          wbiImg: { imgUrl: '', subUrl: '' },
        },
        hasCookie: false,
      }),
    )
    store.dispatch(
      setVideo({
        title: '',
        bvid: '',
        parts: [],
        isLimitedQuality: false,
        contentType: 'video',
      }),
    )
    store.dispatch(setInput(initialInput))
  })

  it('renders the URL hero with VideoForm1 and the login notice when logged out', () => {
    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(screen.getByText('search.hero_title')).toBeInTheDocument()
    expect(screen.getByTestId('video-form1')).toBeInTheDocument()
    // Default user state is logged out → the login notice is shown
    // inside the empty-state column.
    expect(document.querySelector('[data-login-notice]')).not.toBeNull()
  })

  it('renders the bilibili brand icon in the default pink colorway', () => {
    renderWithProviders(<SearchContent />, { route: '/search' })

    // CommandBar (real in this file) renders the mark as an inline
    // aria-hidden svg; assert the colorway by the tile fill
    // (#EC5D85 = pink original).
    const svg = document.querySelector<SVGElement>(
      'svg[viewBox="0 0 1024 1024"][aria-hidden]',
    )
    expect(svg).toBeTruthy()
    expect(svg!.querySelector('path')!.getAttribute('fill')).toBe('#EC5D85')
  })

  it('swaps the brand icon to the blue colorway with the theme preset', () => {
    store.dispatch(
      setSettings({
        ...store.getState().settings,
        themePreset: 'bilibili-blue',
      }),
    )
    renderWithProviders(<SearchContent />, { route: '/search' })

    const svg = document.querySelector<SVGElement>(
      'svg[viewBox="0 0 1024 1024"][aria-hidden]',
    )
    expect(svg).toBeTruthy()
    // Blue colorway tile fill: #5DC6EC (hue-rotated accent family).
    expect(svg!.querySelector('path')!.getAttribute('fill')).toBe('#5DC6EC')
  })

  it('hides the login benefits alert once the user is logged in', () => {
    store.dispatch(
      setUser({
        code: 0,
        message: '',
        ttl: 0,
        data: {
          uname: 'tester',
          isLogin: true,
          wbiImg: { imgUrl: '', subUrl: '' },
        },
        hasCookie: true,
      }),
    )

    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(document.querySelector('[data-login-notice]')).toBeNull()
  })

  it('hides the step 2 section while no video is loaded and not fetching', () => {
    store.dispatch(
      setVideo({
        title: '',
        bvid: '',
        parts: [],
        isLimitedQuality: false,
        contentType: 'video',
      }),
    )
    store.dispatch(setInput(initialInput))

    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(screen.queryByText('search.parts_title')).not.toBeInTheDocument()
    expect(screen.queryAllByTestId('video-part-card')).toHaveLength(0)
    expect(screen.queryAllByTestId('download-button')).toHaveLength(0)
  })

  it('renders the part list and download affordances from the store', () => {
    store.dispatch(setInput(initialInput))
    seedVideo(3)

    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(screen.getByText('search.parts_title')).toBeInTheDocument()
    expect(screen.getAllByTestId('video-part-card')).toHaveLength(3)
    // Nothing selected → the dock shows the hint instead of the CTA.
    expect(screen.queryAllByTestId('download-button')).toHaveLength(0)
    expect(screen.getByText('video.no_parts_selected')).toBeInTheDocument()
    expect(document.querySelector('[data-download-dock] nav')).toBeNull()
  })

  it('opens the shared preview dialog for the clicked part, without a download action', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(3)

    const { user } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })

    // Part 2 (list index 1): the thumbnail click must carry the video
    // bvid, the part name as title and the 1-indexed page into the
    // page-owned dialog.
    const secondCard = screen.getAllByTestId('video-part-card')[1]!
    await user.click(
      within(secondCard).getByRole('button', { name: 'open-preview' }),
    )

    const dialog = screen.getByTestId('preview-dialog')
    expect(dialog).toHaveTextContent('BV1test|Part 2|p2')
    // The download handoff would navigate back to this very page, so
    // the page mounts the dialog with the download action hidden.
    expect(dialog).toHaveTextContent('|no-download')

    // onClose clears the target again (the dialog stays mounted, gated
    // on a null entry).
    await user.click(
      within(dialog).getByRole('button', { name: 'close-preview' }),
    )
    expect(screen.queryByTestId('preview-dialog')).toBeNull()
  })

  it('renders every part in one list without writing a page param', () => {
    store.dispatch(setInput(initialInput))
    seedVideo(MANY_PARTS)

    const { container } = renderWithProviders(<HomeWithSearchEcho />, {
      route: '/search?someParam=1',
    })

    expect(screen.getAllByTestId('video-part-card')).toHaveLength(MANY_PARTS)
    expect(container.querySelector('[data-download-dock] nav')).toBeNull()
    expect(screen.getByTestId('search-echo').textContent).toBe('?someParam=1')
  })

  it('toggles whole-video selection from the toolbar button', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(2)

    const { user } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })

    await user.click(screen.getByRole('button', { name: 'video.select_all' }))
    expect(store.getState().input.partInputs.every((p) => p.selected)).toBe(
      true,
    )

    // Full selection swaps the label; the same control deselects
    await user.click(screen.getByRole('button', { name: 'video.deselect_all' }))
    expect(store.getState().input.partInputs.some((p) => p.selected)).toBe(
      false,
    )
  })

  it('wires the ?url= history entry into onValid1 (URL lands in the store)', async () => {
    store.dispatch(setInput(initialInput))
    const url = 'https://www.bilibili.com/video/BV1entry'

    renderWithProviders(<SearchContent />, {
      route: `/search?url=${encodeURIComponent(url)}`,
    })

    // The history-sync effect forwards the entry's URL into the
    // provider's form-1 submit path; onValid1 validates then dispatches
    // setUrl before the (mocked, data-less) fetch.
    await vi.waitFor(() => {
      expect(store.getState().input.url).toBe(url)
    })
  })

  it('redirects to /init when the app is not initialized', async () => {
    store.dispatch(setInitiated(false))

    renderWithProviders(<RedirectHarness />, { route: '/' })

    expect(await screen.findByText('init-route')).toBeInTheDocument()
  })

  it('strips a legacy page param while keeping other search params', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(MANY_PARTS)
    renderWithProviders(<HomeWithSearchEcho />, {
      route: '/search?page=2&foo=1',
    })

    await vi.waitFor(() =>
      expect(screen.getByTestId('search-echo').textContent).toBe('?foo=1'),
    )
    expect(screen.getAllByTestId('video-part-card')).toHaveLength(MANY_PARTS)
  })

  it('leaves a page param alone while another page is active', () => {
    store.dispatch(setInput(initialInput))
    seedVideo(3)
    function PlaylistEcho() {
      const { search } = useLocation()
      return (
        <>
          <SearchContent />
          <div data-testid="search-echo">{search}</div>
        </>
      )
    }
    renderWithProviders(
      <Routes>
        <Route path="/playlist" element={<PlaylistEcho />} />
      </Routes>,
      { route: '/playlist?page=2' },
    )

    expect(screen.getByTestId('search-echo').textContent).toBe('?page=2')
  })

  it('renders the page content inside the full-width scroll container', () => {
    seedVideo(MANY_PARTS)

    const { container } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })

    // Stacked Step 1 (URL input) sticks to the top INSIDE the page
    // scroller with an opaque background, so Step 2 scrolls under it
    // (classic stacking effect). The scroller spans the full inset
    // width (mirrors PageTemplate bodyScroll) wrapping the centered
    // max-w-[104rem] rail, so the scrollbar rides the window edge.
    const scroller = container.querySelector('.overflow-y-auto')
    expect(scroller).not.toBeNull()
    const form = screen.getByTestId('video-form1')
    expect(scroller!.contains(form)).toBe(true)
    const sticky = form.closest('div.sticky')
    expect(sticky).not.toBeNull()
    expect(sticky!.className).toContain('top-0')
    expect(sticky!.className).toContain('bg-background')
    const rail = scroller!.querySelector('.max-w-\\[104rem\\]')
    expect(rail).not.toBeNull()
    expect(rail!.contains(screen.getAllByTestId('video-part-card')[0]!)).toBe(
      true,
    )
  })

  it('renders the download dock below the scroller', () => {
    seedVideo(MANY_PARTS)

    const { container } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })

    const scroller = container.querySelector('.overflow-y-auto')!
    const dock = container.querySelector<HTMLElement>('[data-download-dock]')!
    expect(dock).not.toBeNull()
    expect(scroller.contains(dock)).toBe(false)
    expect(dock.textContent).toContain('video.no_parts_selected')
  })

  it('mounts a freshly loaded list at the ?p= router deep link target', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(MANY_PARTS) // 12 parts; ?p=12 → index 11
    renderWithProviders(<SearchContent />, { route: '/search?p=12' })

    await vi.waitFor(() => expect(mountInitial).toEqual([expectedLocation(11)]))
  })

  it('mounts at the ?p= target when parts arrive after the page renders', async () => {
    store.dispatch(setInput(initialInput))
    renderWithProviders(<SearchContent />, { route: '/search?p=12' })
    act(() => {
      seedVideo(MANY_PARTS)
    })

    await vi.waitFor(() => expect(mountInitial).toEqual([expectedLocation(11)]))
  })

  it('mounts a freshly loaded list at the ?p= part embedded in the input URL', async () => {
    store.dispatch(
      setInput({
        ...initialInput,
        url: 'https://www.bilibili.com/video/BV1test?p=6',
      }),
    )
    seedVideo(MANY_PARTS)
    renderWithProviders(<SearchContent />, { route: '/search' })

    await vi.waitFor(() =>
      expect(mountInitial).toEqual([expect.objectContaining({ index: 5 })]),
    )
  })

  it('does not replay the previous video deep link when a new video lands', async () => {
    store.dispatch(
      setInput({
        ...initialInput,
        url: 'https://www.bilibili.com/video/BV1test?p=12',
      }),
    )
    seedVideo(MANY_PARTS)
    renderWithProviders(<SearchContent />, { route: '/search' })
    await vi.waitFor(() => expect(mountInitial).toHaveLength(1))
    const scrollCalls = scrollToIndex.mock.calls.length

    act(() => {
      store.dispatch(
        setInput({
          ...initialInput,
          url: 'https://www.bilibili.com/video/BV1other',
        }),
      )
      seedVideo(20, { bvid: 'BV1other' })
    })

    // The stale index (11) is still valid for the 20-part video, but no
    // new scroll request was issued for it.
    expect(mountInitial).toHaveLength(1)
    expect(scrollToIndex).toHaveBeenCalledTimes(scrollCalls)
  })

  it('does not scroll for a ?p= target outside the list', () => {
    store.dispatch(setInput(initialInput))
    seedVideo(MANY_PARTS)
    renderWithProviders(<SearchContent />, { route: '/search?p=99' })

    expect(screen.getAllByTestId('video-part-card')).toHaveLength(MANY_PARTS)
    expect(scrollToIndex).not.toHaveBeenCalled()
  })

  it('does not scroll for a non-numeric ?p= value', () => {
    store.dispatch(setInput(initialInput))
    seedVideo(MANY_PARTS)
    renderWithProviders(<SearchContent />, { route: '/search?p=abc' })

    expect(scrollToIndex).not.toHaveBeenCalled()
  })

  it('mounts a freshly loaded list at the bangumi episode named by epId', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(4, {
      contentType: 'bangumi',
      epId: 1003,
      parts: Array.from({ length: 4 }, (_, i) => ({
        ...makePart(i),
        epId: 1000 + i,
      })),
    })
    renderWithProviders(<SearchContent />, { route: '/search' })

    await vi.waitFor(() =>
      expect(mountInitial).toEqual([expect.objectContaining({ index: 3 })]),
    )
  })

  it('does not scroll a bangumi whose epId matches no part', () => {
    store.dispatch(setInput(initialInput))
    seedVideo(4, { contentType: 'bangumi', epId: 9999 })
    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(scrollToIndex).not.toHaveBeenCalled()
  })

  it('offsets the initial location by the sticky bar height', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(MANY_PARTS)
    const offsetHeight = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockReturnValue(64)
    renderWithProviders(<SearchContent />, { route: '/search?p=2' })

    await vi.waitFor(() =>
      expect(mountInitial).toEqual([expectedLocation(1, -148)]),
    )
    offsetHeight.mockRestore()
  })

  it('scrolls to the pending-download part once it is cleared', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(MANY_PARTS)
    renderWithProviders(<SearchContent />, { route: '/search' })
    expect(scrollToIndex).not.toHaveBeenCalled()

    act(() => {
      store.dispatch(
        setInput({
          ...initialInput,
          pendingDownload: { bvid: 'x', cid: 1004, page: 4 },
        }),
      )
    })

    await vi.waitFor(() =>
      expect(scrollToIndex).toHaveBeenCalledWith(
        expect.objectContaining({ index: 3 }),
      ),
    )
  })

  it('passes the duplicate-title flag down to the part rows', async () => {
    store.dispatch(setInput(initialInput))
    seedVideo(3, {
      parts: [makePart(0), { ...makePart(1), part: 'Part 1' }, makePart(2)],
    })
    const { user } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })
    await user.click(screen.getByRole('button', { name: 'video.select_all' }))

    const flags = screen
      .getAllByTestId('video-part-card')
      .map((el) => el.dataset.duplicate)
    expect(flags).toEqual(['true', 'true', 'false'])
  })
  // ---- URL page redesign: command bar, hero card, dock CTA ----

  it('renders the hero with format chips and a label wired to the input id', () => {
    renderWithProviders(<SearchContent />, { route: '/search' })

    // The visible label targets the stable id VideoForm1 assigns its
    // input (asserted in VideoForm1.test.tsx) — clicking it focuses the
    // URL field.
    expect(screen.getByText('search.url_label')).toHaveAttribute('for', 'url')
    expect(screen.getByText('search.paste_hint')).toBeInTheDocument()

    const formats = screen.getByRole('group', {
      name: 'search.formats_label',
    })
    for (const pattern of [
      'BV1…',
      'av…',
      'ep… / ss…',
      'b23.tv',
      'lists?sid=…',
    ]) {
      expect(within(formats).getByText(pattern)).toBeInTheDocument()
    }
    // Each pattern carries its category label.
    expect(within(formats).getAllByText('search.format_video')).toHaveLength(2)
    expect(
      within(formats).getByText('search.format_bangumi'),
    ).toBeInTheDocument()
    expect(within(formats).getByText('search.format_short')).toBeInTheDocument()
    expect(
      within(formats).getByText('search.format_playlist'),
    ).toBeInTheDocument()
  })

  it('opens the video collection from the hero card', async () => {
    seedVideo(1, {
      collection: {
        id: 587216,
        title: '拾枝杂谈',
        mid: 37737161,
        count: 10,
      },
    })
    function LocationProbe() {
      const { pathname, search } = useLocation()
      return (
        <div data-testid="search-location">
          {pathname}
          {search}
        </div>
      )
    }
    const { user } = renderWithProviders(
      <>
        <SearchContent />
        <LocationProbe />
      </>,
      { route: '/search' },
    )

    await user.click(screen.getByTestId('collection-link'))

    expect(screen.getByTestId('search-location')).toHaveTextContent(
      `/playlist?url=${encodeURIComponent(
        'https://space.bilibili.com/37737161/lists?sid=587216',
      )}`,
    )
  })

  it('switches to the compact command bar with a video type chip once loaded', () => {
    seedVideo(3)

    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(screen.queryByText('search.hero_title')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('group', { name: 'search.formats_label' }),
    ).toBeNull()
    // The compact bar still embeds the form: the input engine (validation,
    // silent auto-fetch, submit) never unmounts across the state switch.
    expect(screen.getByTestId('video-form1')).toBeInTheDocument()
    // The type/part-count chips belong to the hero card, not the sticky
    // bar (the bar only says which URL is loaded).
    const sticky = screen
      .getByTestId('video-form1')
      .closest<HTMLElement>('div.sticky')!
    expect(within(sticky).queryByText(/search\.type_video/)).toBeNull()
    expect(within(sticky).queryByText('search.parts_count')).toBeNull()
    const hero = screen.getByText('Test Video').closest<HTMLElement>('section')!
    expect(within(hero).getByText(/search\.type_video/)).toBeInTheDocument()
    expect(screen.queryByText(/search\.type_bangumi/)).toBeNull()
  })

  it('labels the hero card chip as bangumi and shows the season', () => {
    seedVideo(2, { contentType: 'bangumi', seasonTitle: 'Test Season' })

    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(screen.getByText(/search\.type_bangumi/)).toBeInTheDocument()
    expect(screen.queryByText(/search\.type_video/)).toBeNull()
    expect(screen.getByText('Test Season')).toBeInTheDocument()
  })

  it('summarizes the loaded video on the hero card', () => {
    seedVideo(3, {
      ownerName: '公式チャンネル',
      pubdate: 1760000000,
      viewCount: 1_280_000,
      replyCount: 8420,
      favoriteCount: 61_000,
    })

    renderWithProviders(<SearchContent />, { route: '/search' })

    // Scope to the hero section: the dock renders the same total-duration
    // key for the selection summary.
    const hero = screen.getByText('Test Video').closest('section')!
    expect(hero).not.toBeNull()
    expect(within(hero).getByText('search.parts_count')).toBeInTheDocument()
    expect(within(hero).getByText('公式チャンネル')).toBeInTheDocument()
    expect(within(hero).getByText('128万')).toBeInTheDocument()
    expect(within(hero).getByText('8420')).toBeInTheDocument()
    expect(within(hero).getByText('6.1万')).toBeInTheDocument()
    expect(within(hero).getByText('search.total_duration')).toBeInTheDocument()
    // No Part-1 duration badge on the thumbnail: it would mislead on
    // multi-part videos where only the "total" chip is the honest number.
    expect(within(hero).queryByText('1:00')).toBeNull()
    // Fixture has no quality restriction → no limited-quality chip.
    expect(within(hero).queryByText('video.quality_limited_title')).toBeNull()
  })

  it('badges the hero card when the video is quality-limited', () => {
    seedVideo(1, { isLimitedQuality: true })

    renderWithProviders(<SearchContent />, { route: '/search' })

    expect(screen.getByText('video.quality_limited_title')).toBeInTheDocument()
  })

  it('does not render a preview button on the hero card', () => {
    seedVideo(3)

    renderWithProviders(<SearchContent />, { route: '/search' })

    // The hero only has Part 1's data — a preview there would silently
    // play Part 1. Each part row carries its own preview button instead.
    expect(
      screen.queryByRole('button', { name: 'search.preview_part' }),
    ).toBeNull()
  })

  it('opens the watch page in the browser from the hero card', async () => {
    seedVideo(1)

    const { user } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })

    await user.click(screen.getByText('search.open_in_browser'))

    expect(openUrl).toHaveBeenCalledWith(
      'https://www.bilibili.com/video/BV1test',
    )
  })

  it('swaps the dock hint for a selection summary and the download CTA', async () => {
    seedVideo(2)

    const { container, user } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })

    const dock = container.querySelector<HTMLElement>('[data-download-dock]')!
    expect(dock).not.toBeNull()
    // Fixed-height box: the scroller above must not resize when the
    // selection (and thus the dock's right-hand content) changes.
    expect(dock.className).toContain('h-12')
    expect(screen.getByText('video.no_parts_selected')).toBeInTheDocument()
    expect(screen.queryByTestId('download-button')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'video.select_all' }))

    expect(within(dock).getByText(/search\.selected_count/)).toBeInTheDocument()
    expect(within(dock).getByText(/search\.total_duration/)).toBeInTheDocument()
    expect(within(dock).queryByText('video.no_parts_selected')).toBeNull()
    expect(screen.getByTestId('download-button')).toBeInTheDocument()
    // Same fixed box with the CTA visible.
    expect(dock.className).toContain('h-12')
  })

  it('lays out the dock as two columns: summary left, download CTA right', async () => {
    seedVideo(MANY_PARTS)

    const { container, user } = renderWithProviders(<SearchContent />, {
      route: '/search',
    })

    const dock = container.querySelector<HTMLElement>('[data-download-dock]')!
    expect(dock.className).toContain('grid-cols-[minmax(0,1fr)_auto]')
    expect(dock.querySelector('nav')).toBeNull()
    expect(
      within(dock).getByText('video.no_parts_selected').className,
    ).toContain('col-start-1')

    await user.click(screen.getByRole('button', { name: 'video.select_all' }))

    expect(
      within(dock).getByText(/search\.selected_count/).className,
    ).toContain('col-start-1')
    const ctaCell = dock.querySelector<HTMLElement>('div.col-start-2')!
    expect(ctaCell).not.toBeNull()
    expect(ctaCell.className).toContain('justify-end')
    expect(within(ctaCell).getByTestId('download-button')).toBeInTheDocument()
  })
})
