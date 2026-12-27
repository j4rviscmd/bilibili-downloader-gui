import type { RootState } from '@/app/store'
import { useAppDispatch, useSelector } from '@/app/store'
import { useInit } from '@/features/init'
import { QRCodeLoginDialog } from '@/features/login'
import type { Video } from '@/features/video'
import {
  resetVideo,
  resetVideoView,
  setInput,
  setVideo,
  useVideoInfo,
  VideoInfoProvider,
} from '@/features/video'
import type { PreviewTarget } from '@/features/video-search'
import { VideoPreviewDialog } from '@/features/video-search'
import VideoPartCard from '@/features/video/ui/VideoPartCard'
import { buildPlaylistUrl } from '@/shared/lib/playlistUrl'
import { stickyTopCover } from '@/shared/lib/scroll'
import { Skeleton } from '@/shared/ui/skeleton'
import { Info } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  Virtuoso,
  type ItemContent,
  type ListItem,
  type VirtuosoHandle,
} from 'react-virtuoso'
import BatchSettingsBar from './BatchSettingsBar'
import CommandBar from './CommandBar'
import DownloadDock from './DownloadDock'
import RecentUrls from './RecentUrls'
import VideoHeroCard from './VideoHeroCard'
import { videoSnapshots } from './videoHistoryCache'

// Shared inline-link styling for the two buttons inside the notice.
const loginLinkClass =
  'text-brand-strong dark:text-brand inline cursor-pointer font-semibold underline'

/**
 * Slim one-line login notice shown while logged out.
 *
 * Replaces the old full-size Alert: the restriction is surfaced where it
 * matters (quality context) without claiming permanent vertical space.
 * Reuses the existing login-benefits copy and QR login dialog.
 *
 * @private
 */
function LoginNotice({ onOpenQr }: { onOpenQr: () => void }) {
  return (
    <div
      data-login-notice
      className="bg-brand-strong/10 border-brand-strong/30 text-foreground flex w-full max-w-2xl items-start gap-2.5 rounded-lg border px-3.5 py-2 text-xs"
    >
      <Info
        className="text-brand-strong dark:text-brand mt-0.5 size-4 shrink-0"
        aria-hidden
      />
      <div className="min-w-0">
        <span data-login-notice-text>
          <Trans
            i18nKey="video.login_benefits_description"
            components={{
              1: (
                <button
                  type="button"
                  onClick={onOpenQr}
                  className={loginLinkClass}
                />
              ),
            }}
          />
        </span>
      </div>
    </div>
  )
}

/**
 * Skeleton matching the loaded layout (compact bar + hero + part rows), so
 * an explicit fetch never causes a layout shift when data lands.
 *
 * @private
 */
function LoadedSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div className="bg-card flex gap-4 rounded-xl border p-4">
        <Skeleton className="aspect-video w-40 shrink-0 rounded-lg md:w-62" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3.5 w-2/5" />
          <div className="flex gap-1.5">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-18 rounded-full" />
          </div>
        </div>
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="bg-card flex items-center gap-3 rounded-xl border p-3"
        >
          <Skeleton className="size-5 rounded" />
          <Skeleton className="h-5 w-8 rounded-full" />
          <Skeleton className="aspect-video w-26 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

function deepLinkTargetIndex(
  browserP: string | null,
  inputUrl: string,
  video: Video,
): number | null {
  // `?p=N` first (router param or the pasted input URL) — an
  // `av…?p=N` URL resolves to a bangumi whose top-level epId points at
  // the DEFAULT episode (episode 1), so honoring epId first scrolled to
  // the top no matter which p the URL named (same root cause as the
  // selection priority fix in shouldSelectPart).
  let pParam = browserP
  if (pParam === null && inputUrl) {
    try {
      pParam = new URL(inputUrl).searchParams.get('p')
    } catch {
      pParam = null
    }
  }
  if (pParam) {
    const page = parseInt(pParam, 10)
    return page >= 1 ? page - 1 : null
  }
  if (video.contentType === 'bangumi' && video.epId !== undefined) {
    // Bangumi URL (no ?p): scroll to the requested episode
    const idx = video.parts.findIndex((p) => p.epId === video.epId)
    return idx >= 0 ? idx : null
  }
  return null
}

type VirtualizedPartListProps = {
  video: Video
  duplicateIndices: number[]
  scrollParent: HTMLDivElement | null
  onPreview: (target: PreviewTarget) => void
  scrollToPartIndex: number | null
  scrollRequestId: number
  initialPartIndex: number | null
}

function VirtualizedPartList({
  video,
  duplicateIndices,
  scrollParent,
  onPreview,
  scrollToPartIndex,
  scrollRequestId,
  initialPartIndex,
}: VirtualizedPartListProps) {
  const virtuosoRef = useRef<VirtuosoHandle>(null)
  const handledRequestIdRef = useRef(scrollRequestId)

  // Why: Virtuoso only applies initialTopMostItemIndex on its first mount,
  // so the sticky-stack offset must be measured before the list renders
  // rather than corrected afterwards (issue #1095). The offset math mirrors
  // the imperative scroll below (issue #1072).
  const [initialResolved, setInitialResolved] = useState(
    initialPartIndex === null,
  )
  const [initialLocation, setInitialLocation] = useState<
    | {
        index: number
        align: 'start'
        behavior: 'smooth'
        offset: number
      }
    | undefined
  >(undefined)
  const [itemsRendered, setItemsRendered] = useState(false)
  const markItemsRendered = useCallback((items: ListItem<unknown>[]) => {
    if (items.length > 0) setItemsRendered(true)
  }, [])
  useLayoutEffect(() => {
    if (initialResolved || initialPartIndex === null || !scrollParent) return
    setInitialLocation({
      index: initialPartIndex,
      align: 'start',
      behavior: 'smooth',
      offset: -(stickyTopCover(scrollParent) + 20),
    })
    setInitialResolved(true)
  }, [initialResolved, initialPartIndex, scrollParent])

  const itemContent = useCallback<ItemContent<Video['parts'][number], unknown>>(
    (index, part) => (
      <div data-part-index={index}>
        <VideoPartCard
          video={video}
          page={index + 1}
          isDuplicate={duplicateIndices.includes(index)}
          onThumbnailClick={() =>
            onPreview({
              bvid: video.bvid,
              title: part.part,
              page: index + 1,
            })
          }
        />
      </div>
    ),
    [video, duplicateIndices, onPreview],
  )

  const computeItemKey = useCallback(
    (_: number, part: Video['parts'][number]) => part.cid,
    [],
  )

  useEffect(() => {
    if (scrollRequestId === handledRequestIdRef.current) return
    if (!scrollParent) return
    handledRequestIdRef.current = scrollRequestId
    if (scrollToPartIndex === null) return
    if (scrollToPartIndex < 0 || scrollToPartIndex >= video.parts.length) {
      return
    }
    // Why: Virtuoso anchors align:'start' to the scroller's top edge, where
    // the sticky Step 1 / Step 2 bars overlay the list — the offset mirrors
    // scrollElementWithinScroller's position math (sticky-stack cover +
    // breathing room) so the deep-linked part lands below the stack, not
    // behind it (issue #1072).
    virtuosoRef.current?.scrollToIndex({
      index: scrollToPartIndex,
      align: 'start',
      behavior: 'smooth',
      offset: -(stickyTopCover(scrollParent) + 20),
    })
  }, [scrollRequestId, scrollParent, scrollToPartIndex, video.parts.length])

  // data-part-list stays on the list container: E2E selectors scope to it
  // (helpers/selectors.ts DATA_PART_LIST) and use its existence as the
  // parts-loaded signal.
  return initialResolved ? (
    <div data-part-list={itemsRendered ? '' : undefined}>
      <Virtuoso
        ref={virtuosoRef}
        customScrollParent={scrollParent ?? undefined}
        style={scrollParent ? undefined : { height: '100%' }}
        data={video.parts}
        defaultItemHeight={90}
        increaseViewportBy={200}
        computeItemKey={computeItemKey}
        itemContent={itemContent}
        initialTopMostItemIndex={initialLocation}
        itemsRendered={markItemsRendered}
      />
    </div>
  ) : null
}

/**
 * Internal search page content component.
 *
 * Single-flow composition (URL acquisition redesign): command bar → video
 * hero → part rows → bottom dock. Wizard step cards are gone; the empty,
 * fetching and loaded states each render the same skeleton of surfaces so
 * transitions never reflow the page.
 *
 * @private
 */
function SearchContentInner() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    video,
    videoId,
    duplicateIndices,
    onValid1,
    isFetching,
    isSilentFetching,
    input,
    selectedCount,
  } = useVideoInfo()
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const user = useSelector((state: RootState) => state.user)
  const isLoggedIn = user.hasCookie && user.data?.isLogin
  const [isQrLoginDialogOpen, setIsQrLoginDialogOpen] = useState(false)
  // Page-level scroll container (whole-page scroll, Qiita-style): its
  // scrollbar rides the window edge. State (not a ref) because the page
  // change reset below reads it inside a callback.
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null)

  // Fetch in flight that the UI should reflect (explicit submit). The
  // silent auto-fetch on input pause is excluded from the dock gating
  // below — but NOT from the fetching view: any fetch swaps the empty
  // state for the skeleton screen (mockup state B).
  const isExplicitFetching = isFetching && !isSilentFetching

  // Canonical id of the video currently in the store, derived the same
  // way the context derives `videoId` from the typed URL (videos use the
  // bvid, bangumi the first part's av id).
  const loadedVideoId = useMemo(
    () =>
      video.parts.length === 0
        ? null
        : video.contentType === 'bangumi'
          ? `av${video.parts[0]?.aid ?? ''}`
          : video.bvid,
    [video],
  )
  // Fetching a DIFFERENT video while one is already loaded: the store
  // still holds the previous video's parts, so without this the stale
  // content stayed on screen (with only the input spinner as feedback)
  // until the new data landed. Same-video refetch keeps the content.
  const isSwitchingVideo =
    isFetching &&
    loadedVideoId !== null &&
    videoId !== null &&
    videoId !== loadedVideoId

  // ---- History navigation: back/forward walks the empty page and each
  // fetched video, mirroring the video-search page's ?q= entries (one
  // ?url= entry per fetched video). Three cooperating pieces:
  // 1. the mirror effect snapshots the loaded state under its URL —
  //    slices are immutable, so the snapshot holds references only,
  // 2. the layout sync effect below aligns store ↔ entry BEFORE paint
  //    (restore from snapshot, fresh fetch, or view reset), so the
  //    wrong video never flashes,
  // 3. the push branch records the entry once a fetch lands.
  const urlParam = searchParams.get('url')
  const { pathname } = useLocation()
  // The store holds a fully-landed video matching the typed URL — the
  // state both effects below mirror and record under input.url.
  const hasLandedVideo =
    Boolean(input.url) &&
    video.parts.length > 0 &&
    videoId != null &&
    videoId === loadedVideoId

  // Continuous mirror: while a fully-landed video is displayed, keep the
  // latest edits (filenames, selections, resolved quality) cached under
  // its URL so a later back/forward restores them exactly.
  useEffect(() => {
    if (!hasLandedVideo || isFetching) return
    videoSnapshots.set(input.url, { video, input })
  }, [hasLandedVideo, input, video, isFetching])

  // One fresh fetch per URL per mount: a failed fetch leaves the hero
  // view; revisiting that entry must not retry the request forever.
  const attemptedUrlsRef = useRef(new Set<string>())
  const prevUrlParamRef = useRef<string | null>(null)
  // URL of an entry record this effect has issued but not yet observed
  // in `urlParam`. A close (× → setSearchParams({})) racing that same
  // commit overwrites the record before this effect ever sees it — the
  // transition ref alone would never notice, and the loaded video would
  // survive on the empty entry. The ref turns that into a detectable
  // "superseded push" state.
  const pendingPushRef = useRef<string | null>(null)
  const closedRef = useRef(false)

  useLayoutEffect(() => {
    // Hidden-copy guard: the persistent layout keeps this page mounted
    // (display:none) while another page is active, and searchParams then
    // describe THAT page's location — not ours. Syncing from the hidden
    // copy would wipe the loaded video on every page leave and stamp a
    // junk ?url= entry onto the other page's history when an in-flight
    // fetch lands. prevUrlParamRef stays frozen, so the first sync after
    // returning compares against the last entry seen while this page was
    // active — the same hidden idle-copy hazard the video-search page
    // documents for its /popular redirect.
    if (pathname !== '/search') return
    // A fetch in flight owns the store (the landing commit re-runs this
    // effect); pendingDownload owns the next fetch — neither may be
    // fought over by an entry sync.
    if (isFetching || input.pendingDownload) return

    const prevUrlParam = prevUrlParamRef.current
    const urlParamChanged = prevUrlParam !== urlParam
    prevUrlParamRef.current = urlParam
    if (urlParamChanged && urlParam) closedRef.current = false

    if (!urlParam) {
      const closeArrival = closedRef.current
      closedRef.current = false
      // A fetch that landed after the close's empty entry was pushed
      // (× close → immediate refetch) owns the store: record its entry
      // instead of wiping the just-landed video below. The close signal
      // keeps history navigation (Back to an older empty entry) on the
      // reset path.
      if (hasLandedVideo && closeArrival) {
        pendingPushRef.current = input.url
        setSearchParams({ url: input.url })
        return
      }
      // Arrived at the empty entry (back/forward, or the × close): drop
      // the loaded view so the hero shows — the snapshot was mirrored
      // above, so forward restores the video. `pendingPushRef` catches
      // the close that overwrote a just-issued entry record in the same
      // commit (no `urlParamChanged` transition ever fired). Without a
      // reset, fall through: a video that just landed on the empty entry
      // still needs its entry recorded by the push branch below.
      if (
        video.parts.length > 0 &&
        (urlParamChanged || pendingPushRef.current !== null)
      ) {
        dispatch(resetVideoView())
        dispatch(resetVideo())
        pendingPushRef.current = null
        return
      }
      // Consume a superseded push here too: the racing close already
      // reset the store (parts === 0) and skips the branch above, and a
      // ref surviving the empty entry would reset the NEXT video that
      // lands on it.
      pendingPushRef.current = null
    } else {
      pendingPushRef.current = null
    }

    if (urlParamChanged && urlParam) {
      // Arrived at a video entry via back/forward: instant snapshot
      // restore when this session loaded it before, fresh fetch once
      // otherwise.
      if (input.url === urlParam && video.parts.length > 0) return
      const snap = videoSnapshots.get(urlParam)
      if (snap) {
        dispatch(setVideo(snap.video))
        dispatch(setInput(snap.input))
        return
      }
      if (!attemptedUrlsRef.current.has(urlParam)) {
        attemptedUrlsRef.current.add(urlParam)
        void onValid1(urlParam)
      }
      return
    }

    // Entry unchanged but a fetch landed on it (Enter submit, silent
    // auto-fetch, RecentUrls re-fetch): record the entry. Layout timing
    // keeps the compact view and the new entry in the same paint.
    if (hasLandedVideo && urlParam !== input.url) {
      pendingPushRef.current = input.url
      setSearchParams({ url: input.url })
    }
  }, [
    urlParam,
    pathname,
    isFetching,
    input.url,
    input.pendingDownload,
    video.parts.length,
    hasLandedVideo,
    dispatch,
    onValid1,
    setSearchParams,
  ])

  // Check for p parameter (part number)
  const browserP = searchParams.get('p')

  // Use useState for scrollToPartIndex to ensure re-renders propagate to child components
  const [scrollToPartIndex, setScrollToPartIndex] = useState<number | null>(
    null,
  )

  // Track scroll request timestamp to ensure each navigation triggers scroll
  const [scrollRequestId, setScrollRequestId] = useState(0)

  const deepLinkIndex = deepLinkTargetIndex(browserP, input.url, video)
  const initialPartIndex =
    deepLinkIndex !== null && deepLinkIndex < video.parts.length
      ? deepLinkIndex
      : null

  // Track previous pendingDownload to detect when it's cleared
  const prevPendingDownloadRef = useRef<typeof input.pendingDownload>(null)

  useEffect(() => {
    if (video.parts.length === 0 || isFetching) return

    // Note: already-mounted lists still scroll imperatively on deep-link
    // changes; only a fresh mount takes initialPartIndex (issue #1095).
    const targetIndex = deepLinkTargetIndex(browserP, input.url, video)

    setScrollToPartIndex(targetIndex)
    if (targetIndex !== null) {
      setScrollRequestId((prev) => prev + 1)
    }
  }, [browserP, input.url, video, isFetching])

  // Trigger scroll after pendingDownload is cleared (video info fetch complete)
  useEffect(() => {
    const prevPending = prevPendingDownloadRef.current
    prevPendingDownloadRef.current = input.pendingDownload

    if (video.parts.length === 0 || isFetching) return

    if (prevPending && !input.pendingDownload) {
      const targetIndex = prevPending.page - 1
      setScrollToPartIndex(targetIndex)
      setScrollRequestId((prev) => prev + 1)
    }
  }, [input.pendingDownload, video.parts.length, isFetching])

  // Why: nothing reads `page` anymore — pagination is gone (issue #1072) —
  // but URLs written by the removed pager still carry it; strip the dead
  // param instead of leaving a meaningless segment in the URL. The pathname
  // guard scopes the rewrite to /search: PersistentPageLayout keeps this
  // component mounted under other routes, whose searchParams must not be
  // touched.
  useEffect(() => {
    if (pathname !== '/search' || !searchParams.has('page')) return
    const newParams = new URLSearchParams(searchParams)
    newParams.delete('page')
    setSearchParams(newParams, { replace: true })
  }, [pathname, searchParams, setSearchParams])

  // Shared preview dialog (hero thumbnail + part thumbnails)
  const [preview, setPreview] = useState<PreviewTarget | null>(null)

  // Any in-flight fetch — explicit 取得 press OR the debounced auto-fetch —
  // swaps the empty state for the fetching view (compact bar + skeleton),
  // per the mockup's state B. Keeping the hero visible until data lands
  // left the only feedback as the input's inline spinner.
  const hasContent = video.parts.length > 0 || isFetching
  const isLoaded =
    video.parts.length > 0 && !isExplicitFetching && !isSwitchingVideo
  const totalSelectedSeconds = useMemo(
    () =>
      input.partInputs
        .filter((pi) => pi.selected)
        .reduce((s, pi) => s + pi.duration, 0),
    [input.partInputs],
  )

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Page-level scroll container: the scrollbar rides the window edge
          (Qiita-style, mirroring PageTemplate's `bodyScroll` mode). This
          page owns its wrappers (no PageTemplate header), so it repeats
          PageTemplate.tsx's max-w-[104rem] rail token and must stay in
          lockstep with it. The bottom dock is a flex sibling BELOW this
          scroller so the download CTA stays reachable without scrolling. */}
      <div
        ref={setScrollEl}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
      >
        <div className="mx-auto flex min-h-full w-full max-w-[104rem] flex-col pt-3">
          <QRCodeLoginDialog
            open={isQrLoginDialogOpen}
            onOpenChange={setIsQrLoginDialogOpen}
          />

          {hasContent ? (
            <>
              <CommandBar
                variant="compact"
                onClose={() => {
                  closedRef.current = true
                }}
              />
              <div className="px-3 pt-3 sm:px-6">
                {video.parts.length === 0 || isSwitchingVideo ? (
                  <LoadedSkeleton />
                ) : (
                  <>
                    <VideoHeroCard
                      video={video}
                      onOpenLogin={() => setIsQrLoginDialogOpen(true)}
                      onOpenCollection={(collection) =>
                        navigate({
                          pathname: '/playlist',
                          search: `?url=${encodeURIComponent(
                            buildPlaylistUrl(collection, video.bvid),
                          )}`,
                        })
                      }
                    />
                    <BatchSettingsBar />
                    <div className="mt-5 mb-2 flex flex-wrap items-baseline gap-2.5 px-0.5">
                      <h3 className="text-sm font-bold">
                        {t('search.parts_title')}
                      </h3>
                      <span className="text-muted-foreground text-xs">
                        {t('search.parts_count', {
                          count: video.parts.length,
                        })}
                      </span>
                    </div>
                    <VirtualizedPartList
                      video={video}
                      duplicateIndices={duplicateIndices}
                      scrollParent={scrollEl}
                      onPreview={setPreview}
                      scrollToPartIndex={scrollToPartIndex}
                      scrollRequestId={scrollRequestId}
                      initialPartIndex={initialPartIndex}
                    />
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6 pt-3 pb-6">
              <CommandBar variant="hero" />
              <RecentUrls onRefetch={(url) => void onValid1(url)} />
              {!isLoggedIn && (
                <LoginNotice onOpenQr={() => setIsQrLoginDialogOpen(true)} />
              )}
            </div>
          )}
        </div>
      </div>
      {/* Bottom dock: always visible once parts are loaded, and the fixed
          height keeps the scroller resize-stable across selection changes. */}
      {isLoaded && (
        <DownloadDock
          selectedCount={selectedCount}
          totalSeconds={totalSelectedSeconds}
        />
      )}
      {/* Why showDownload=false: the download action hands off to this
          very page (usePendingDownload navigates to /search) — here the
          user already has the parts open, so only the preview and
          browser actions make sense. */}
      <VideoPreviewDialog
        entry={preview}
        onClose={() => setPreview(null)}
        showDownload={false}
      />
    </div>
  )
}

/**
 * Search page content component (main application view, issue #691).
 *
 * Wraps the inner content in the video info provider so URL fetching,
 * part selection and download state are shared across the command bar,
 * hero card, part rows and dock.
 */
export function SearchContent() {
  const { initiated } = useInit()
  const navigate = useNavigate()

  useEffect(() => {
    if (!initiated) {
      navigate('/init', { replace: true })
    }
  }, [initiated, navigate])

  if (!initiated) return null

  return (
    <VideoInfoProvider>
      <SearchContentInner />
    </VideoInfoProvider>
  )
}

export default SearchContent
