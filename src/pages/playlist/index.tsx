import { useAppDispatch } from '@/app/store'
import {
  ensurePlaylistParts,
  loadNextSpacePage,
  pruneSelection,
  resetPlaylistUi,
  setBatch,
  toggleExpanded,
  toggleShowAll,
  useFetchPlaylistQuery,
  usePlaylistSelection,
  type PlaylistVideo,
} from '@/features/playlist'
import { useSettings } from '@/features/settings/useSettings'
import { HARD_DEFAULT_LANS_UI } from '@/features/video'
import { buildVideoUrl } from '@/features/video/lib/utils'
import { BATCH_CONFIRM_OVER } from '@/shared/hooks/useAddBatchToQueue'
import { usePageTitle } from '@/shared/hooks/usePageTitle'
import { mapBackendError } from '@/shared/lib/mapBackendError'
import { extractPlaylistRef } from '@/shared/lib/playlistUrl'
import {
  enqueuePlaylistSelection,
  type PlaylistEnqueueVideo,
  type QueueTargetSettings,
} from '@/shared/queue'
import { BatchQueueConfirmDialog } from '@/shared/ui/BatchQueueConfirmDialog'
import { toast } from '@/shared/ui/toast'
import { VideoListSkeleton } from '@/shared/ui/VideoListSkeleton'
import { skipToken } from '@reduxjs/toolkit/query'
import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Virtuoso, type ItemContent } from 'react-virtuoso'
import PlaylistBatchSettings from './PlaylistBatchSettings'
import PlaylistDownloadDock from './PlaylistDownloadDock'
import PlaylistHeroCard from './PlaylistHeroCard'
import { PlaylistUrlBar } from './PlaylistUrlBar'
import PlaylistVideoItem from './PlaylistVideoItem'

export function PlaylistContent() {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { settings } = useSettings()
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null)
  const [confirming, setConfirming] = useState(false)
  usePageTitle('nav.search')

  const active = pathname === '/playlist'
  // Why: this page stays mounted but hidden while /search is active
  // (src/shared/layout/PersistentPageLayout.tsx); freezing the last url
  // keeps the query cache entry and the reset-once-per-playlist effect
  // stable, so the user's selection survives a round-trip to /search
  // (issue #1065).
  const [lastUrlParam, setLastUrlParam] = useState<string | null>(null)
  useEffect(() => {
    if (active) setLastUrlParam(searchParams.get('url'))
  }, [active, searchParams])
  const urlParam = active ? searchParams.get('url') : lastUrlParam
  const ref = useMemo(
    () => (urlParam ? extractPlaylistRef(urlParam) : null),
    [urlParam],
  )
  const {
    currentData: playlist,
    isFetching,
    error,
    refetch,
  } = useFetchPlaylistQuery(ref ?? skipToken)
  const selection = usePlaylistSelection(playlist, active)
  const { selectedVideoCount, selectedFileCount, hasWholeVideos, spaceMore } =
    selection

  useEffect(() => {
    if (scrollEl) scrollEl.scrollTop = 0
  }, [ref, scrollEl])
  const playlistKey = playlist ? `${playlist.kind}:${playlist.id}` : null
  const playlistTitle = playlist?.title ?? null
  const lastResetKeyRef = useRef<string | null>(null)
  // Why: the playlist screen is a batch-download flow — a freshly loaded
  // collection starts fully selected (known pages, else the 'all'
  // placeholder) with the subfolder defaulting to the playlist title
  // (issue #1065).
  useEffect(() => {
    if (!playlistKey || lastResetKeyRef.current === playlistKey) return
    lastResetKeyRef.current = playlistKey
    dispatch(
      resetPlaylistUi({
        outputSubdir: playlistTitle,
        videos: playlist?.videos,
      }),
    )
  }, [dispatch, playlistKey, playlistTitle, playlist?.videos])

  useEffect(() => {
    if (!playlist || lastResetKeyRef.current !== playlistKey) return
    dispatch(pruneSelection(playlist.videos.map((v) => v.bvid)))
  }, [dispatch, playlist, playlistKey])

  const openPlaylist = useCallback(
    (url: string) => {
      const next = extractPlaylistRef(url)
      const samePlaylist =
        next !== null &&
        ref !== null &&
        next.kind === ref.kind &&
        next.id === ref.id &&
        next.mid === ref.mid &&
        next.bvid === ref.bvid
      if (samePlaylist) void refetch()
      else setSearchParams({ url })
    },
    [setSearchParams, ref, refetch],
  )
  const openVideo = useCallback(
    (url: string) =>
      navigate({
        pathname: '/search',
        search: `?url=${encodeURIComponent(url)}`,
      }),
    [navigate],
  )

  const { expanded, partsStatus, showAll } = selection
  const handleToggleExpanded = useCallback(
    (bvid: string) => {
      const video = playlist?.videos.find((v) => v.bvid === bvid)
      if (video && !video.parts && !expanded.includes(bvid) && ref) {
        void dispatch(ensurePlaylistParts({ ref, bvid })).then((result) => {
          if (ensurePlaylistParts.fulfilled.match(result) && result.payload) {
            dispatch(toggleExpanded(bvid))
          }
        })
        return
      }
      dispatch(toggleExpanded(bvid))
    },
    [playlist, expanded, ref, dispatch],
  )

  const {
    selection: selectedPages,
    selectedPages: pagesOf,
    toggleVideo,
    togglePart,
    batch,
  } = selection
  const enqueueVideos = useMemo(
    (): PlaylistEnqueueVideo[] =>
      (playlist?.videos ?? []).flatMap((video): PlaylistEnqueueVideo[] => {
        const pages = selectedPages[video.bvid]
        if (pages === undefined || pages.length === 0) return []
        const entry = {
          videoId: video.bvid,
          title: video.title,
          thumbnailUrl: video.cover,
        }
        if (pages === 'all') return [{ ...entry, parts: null }]
        const titles = new Map(
          (video.parts ?? []).map((p) => [p.page, p.title]),
        )
        return [
          {
            ...entry,
            parts: pages.map((page) => ({
              page,
              title: titles.get(page) ?? null,
            })),
          },
        ]
      }),
    [playlist, selectedPages],
  )

  const enqueue = useCallback(async () => {
    setConfirming(false)
    const result = await dispatch(
      enqueuePlaylistSelection({ videos: enqueueVideos, settings: batch }),
    ).unwrap()
    const atLeast = result.wholeVideos > 0 ? '_at_least' : ''
    toast.success(
      t(
        result.skipped > 0
          ? `playlist.added_with_skipped${atLeast}`
          : `playlist.added${atLeast}`,
        {
          videos: result.addedVideos,
          files: result.addedFiles,
          skipped: result.skipped,
        },
      ),
    )
    selection.clear()
  }, [dispatch, enqueueVideos, batch, t, selection.clear])

  const requestAdd = useCallback(() => {
    if (Math.max(selectedVideoCount, selectedFileCount) >= BATCH_CONFIRM_OVER) {
      setConfirming(true)
    } else void enqueue()
  }, [selectedVideoCount, selectedFileCount, enqueue])

  const handlePatchBatch = useCallback(
    (patch: Partial<QueueTargetSettings>) => dispatch(setBatch(patch)),
    [dispatch],
  )
  const handleToggleShowAll = useCallback(
    (bvid: string) => dispatch(toggleShowAll(bvid)),
    [dispatch],
  )
  const handleOpenInSearch = useCallback(
    (bvid: string) => openVideo(buildVideoUrl(bvid, 1)),
    [openVideo],
  )
  const playlistKind = playlist?.kind
  const pendingEndReachedRef = useRef(false)
  const handleEndReached = useCallback(() => {
    if (
      !ref ||
      !playlist ||
      playlist.kind !== 'space' ||
      playlist.nextPage == null
    ) {
      return
    }
    if (isFetching) {
      pendingEndReachedRef.current = true
      return
    }
    // Why: loadNextSpacePage returns early while spaceMore is 'loading' (src/features/playlist/model/playlistSlice.ts), so an end-reached here must be remembered and replayed once idle
    if (spaceMore !== 'idle') {
      if (spaceMore === 'loading') pendingEndReachedRef.current = true
      return
    }
    void dispatch(loadNextSpacePage({ ref }))
  }, [ref, playlist, isFetching, spaceMore, dispatch])

  useEffect(() => {
    if (!pendingEndReachedRef.current) return
    if (
      !ref ||
      !playlist ||
      playlist.kind !== 'space' ||
      playlist.nextPage == null
    ) {
      pendingEndReachedRef.current = false
      return
    }
    if (isFetching || spaceMore !== 'idle') return
    pendingEndReachedRef.current = false
    void dispatch(loadNextSpacePage({ ref }))
  }, [ref, playlist, isFetching, spaceMore, dispatch])

  const handleRetryLoadMore = useCallback(() => {
    if (!ref) return
    void dispatch(loadNextSpacePage({ ref }))
  }, [dispatch, ref])

  const spaceFooter = useMemo(
    () => ({
      Footer: () => {
        if (playlistKind !== 'space' || spaceMore === 'idle') return null
        if (spaceMore === 'loading') {
          return (
            <div className="text-muted-foreground flex items-center justify-center gap-2 py-4 text-xs">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {t('playlist.loading_more')}
            </div>
          )
        }
        return (
          <div
            role="alert"
            className="flex items-center justify-center gap-2 py-4 text-xs"
          >
            <span className="text-muted-foreground">
              {t('playlist.load_more_failed')}
            </span>
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={handleRetryLoadMore}
            >
              {t('playlist.retry')}
            </button>
          </div>
        )
      },
    }),
    [playlistKind, spaceMore, t, handleRetryLoadMore],
  )

  const renderItem = useCallback<ItemContent<PlaylistVideo, unknown>>(
    (_, video) => (
      <div className="py-1">
        <PlaylistVideoItem
          video={video}
          expanded={expanded.includes(video.bvid)}
          selectedPages={pagesOf(video.bvid)}
          partsStatus={partsStatus[video.bvid]}
          showAll={showAll.includes(video.bvid)}
          onToggleVideo={toggleVideo}
          onToggleExpanded={handleToggleExpanded}
          onTogglePart={togglePart}
          onToggleShowAll={handleToggleShowAll}
          onOpenInSearch={handleOpenInSearch}
        />
      </div>
    ),
    [
      expanded,
      pagesOf,
      partsStatus,
      showAll,
      toggleVideo,
      handleToggleExpanded,
      togglePart,
      handleToggleShowAll,
      handleOpenInSearch,
    ],
  )

  const errorKey = error ? mapBackendError(String(error)) : null
  const loadingList = (
    <div className="mx-auto w-full max-w-[104rem] px-3 pt-3 sm:px-6">
      <VideoListSkeleton rows={3} label={t('playlist.videos')} />
    </div>
  )

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      data-testid="playlist-view"
    >
      <PlaylistUrlBar
        initialUrl={urlParam}
        active={active}
        onOpenPlaylist={openPlaylist}
        onOpenVideo={openVideo}
      />
      <div
        ref={setScrollEl}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
      >
        {!ref ? (
          <div className="mx-auto flex min-h-full w-full max-w-[104rem] flex-col items-center justify-center gap-3 px-6 pt-10 pb-6 text-center">
            <p className="text-muted-foreground text-sm">
              {t('playlist.paste_hint')}
            </p>
          </div>
        ) : error ? (
          isFetching ? (
            loadingList
          ) : (
            <p
              role="alert"
              className="text-destructive mx-auto w-full max-w-[104rem] px-3 pt-6 sm:px-6 sm:text-sm"
            >
              <span className="block">{t('playlist.load_failed')}</span>
              <span className="block">
                {errorKey ? t(errorKey) : String(error)}
              </span>
            </p>
          )
        ) : !playlist ? (
          isFetching && loadingList
        ) : (
          <div className="mx-auto w-full max-w-[104rem] px-3 pt-3 pb-6 sm:px-6">
            <PlaylistHeroCard playlist={playlist} />
            <PlaylistBatchSettings
              fileCount={selectedFileCount}
              allSelected={selection.isEverythingSelected}
              onSelectAll={() => selection.selectAll()}
              kind={playlist.kind}
              playlistTitle={playlist.title}
              baseDir={settings.dlOutputPath ?? ''}
              fallbackMode={settings.defaultSubtitleMode ?? 'off'}
              fallbackDanmaku={settings.defaultDanmaku ?? false}
              hardDefaultLans={
                settings.defaultSubtitleHardLans?.length
                  ? settings.defaultSubtitleHardLans
                  : HARD_DEFAULT_LANS_UI
              }
              value={batch}
              onChange={handlePatchBatch}
            />
            <div className="mt-5 mb-2 flex items-baseline gap-2.5 px-0.5">
              <h3 className="text-sm font-bold">{t('playlist.videos')}</h3>
              <span
                className="text-muted-foreground text-xs"
                data-testid="playlist-video-count"
              >
                {playlist.nextPage != null
                  ? t('playlist.video_count_loaded', {
                      count: playlist.total,
                      loaded: playlist.videos.length,
                    })
                  : t('playlist.video_count', {
                      count: playlist.videos.length,
                    })}
              </span>
            </div>
            <Virtuoso
              customScrollParent={scrollEl ?? undefined}
              style={scrollEl ? undefined : { height: '100%' }}
              data={playlist.videos}
              defaultItemHeight={130}
              itemContent={renderItem}
              endReached={handleEndReached}
              components={spaceFooter}
            />
          </div>
        )}
      </div>
      {playlist && (
        <PlaylistDownloadDock
          videoCount={selectedVideoCount}
          fileCount={selectedFileCount}
          wholeVideos={hasWholeVideos}
          onAdd={requestAdd}
        />
      )}
      {confirming && (
        <BatchQueueConfirmDialog
          title={t(
            hasWholeVideos
              ? 'playlist.confirm_title_at_least'
              : 'playlist.confirm_title',
            {
              videos: selectedVideoCount,
              files: selectedFileCount,
            },
          )}
          count={selectedFileCount}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void enqueue()}
        />
      )}
    </div>
  )
}

export default PlaylistContent
