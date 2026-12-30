import { store, useSelector } from '@/app/store'
import {
  removeFavoriteVideos,
  reportFavoriteError,
} from '@/features/favorite/api/favoriteApi'
import { useFavorite } from '@/features/favorite/hooks/useFavorite'
import { removeVideos } from '@/features/favorite/model/favoriteSlice'
import { clearFavoriteVideos } from '@/features/favorite/model/favoriteStateCache'
import type { FavoriteVideo } from '@/features/favorite/types'
import FavoriteList from '@/features/favorite/ui/FavoriteList'
import FolderSelector from '@/features/favorite/ui/FolderSelector'
import { VideoPreviewDialog, type PreviewTarget } from '@/features/video-search'
import { useAddBatchToQueue } from '@/shared/hooks/useAddBatchToQueue'
import { useListSelection } from '@/shared/hooks/useListSelection'
import { usePageTitle } from '@/shared/hooks/usePageTitle'
import { usePendingDownload } from '@/shared/hooks/usePendingDownload'
import { PageTemplate } from '@/shared/layout'
import { BatchQueueBar } from '@/shared/ui/BatchQueueBar'
import { BatchQueueConfirmDialog } from '@/shared/ui/BatchQueueConfirmDialog'
import { Button } from '@/shared/ui/button'
import { toast } from '@/shared/ui/toast'
import { RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

/**
 * Favorite page content component.
 *
 * This is the content portion of the favorite page without the layout wrapper.
 * It should be rendered inside a PageLayoutShell or similar layout.
 *
 * Provides a favorites management interface including:
 * - Folder selection dropdown
 * - Virtual scrolling for large lists
 * - Download navigation with confirmation
 *
 * @example
 * ```tsx
 * // Inside PersistentPageLayout
 * <FavoriteContent />
 * ```
 */
export function FavoriteContent() {
  const { t } = useTranslation()
  // Why a state (not a ref): Virtuoso's customScrollParent needs the
  // element as a prop, so the ref callback is a setState that re-renders
  // the list once PageTemplate's scroll container mounts.
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null)
  const [pendingRemove, setPendingRemove] = useState<FavoriteVideo[] | null>(
    null,
  )
  const [preview, setPreview] = useState<PreviewTarget | null>(null)
  const user = useSelector((state) => state.user)
  const handleDownload = usePendingDownload()

  const mid = user.data?.isLogin ? (user.data.mid ?? null) : null

  const {
    folders,
    selectedFolderId,
    videos,
    hasMore,
    loading,
    foldersLoading,
    selectFolder,
    loadMore,
    refresh,
  } = useFavorite(mid)

  const { pathname } = useLocation()
  // Why: attr !== 0 marks deleted/invalid favorites, which have nothing to
  // download (references/bilibili-api-docs/docs/fav/list.md:106).
  const selectable = useMemo(() => videos.filter((v) => v.attr === 0), [videos])
  const keys = useMemo(() => selectable.map((v) => v.id), [selectable])
  const selection = useListSelection(keys, pathname === '/favorite')
  const selected = useMemo(
    () => new Set(selection.selectedKeys),
    [selection.selectedKeys],
  )
  const { add: addBatch, confirmDialog } = useAddBatchToQueue()

  usePageTitle('favorite.title')

  /**
   * Handles download request for a favorite video.
   *
   * Sets the video as pending download and navigates to the home page
   * where the actual download flow continues.
   *
   * @param video - The favorite video to download
   */
  const onDownload = (video: FavoriteVideo) => {
    // Why: the favorites API's `page` is the part count, not a target part —
    // row actions always target P1 (references/bilibili-api-docs/docs/fav/list.md:105, issue #1055).
    handleDownload(video.bvid, null, 1)
  }

  const handleAdd = async () => {
    const added = await addBatch(
      selectable
        .filter((v) => selection.isSelected(v.id))
        .map((v) => ({
          videoId: v.bvid,
          // Why: same as onDownload — a favorite's `page` is its part count,
          // so the batch target is P1 (references/bilibili-api-docs/docs/fav/list.md:105).
          page: 1,
          cid: null,
          title: v.title,
          thumbnailUrl: v.cover,
        })),
    )
    if (added) selection.clear()
  }

  const confirmRemove = async () => {
    const targets = pendingRemove
    const folderId = selectedFolderId
    setPendingRemove(null)
    if (!targets?.length || folderId == null) return

    const ids = targets.map((v) => v.id)
    try {
      await removeFavoriteVideos(folderId, ids)
    } catch (err) {
      await reportFavoriteError(err)
      return
    }
    store.dispatch(removeVideos({ ids, folderId }))
    if (mid != null) clearFavoriteVideos(mid, folderId, ids)
    selection.clear()
    toast.success(t('favorite.removed', { count: targets.length }))
    if (hasMore) void refresh()
  }

  const folderTitle = folders.find((f) => f.id === selectedFolderId)?.title

  /**
   * Handles manual refresh of the favorite list.
   *
   * Re-fetches data and shows a success toast.
   */
  const handleRefresh = () => {
    refresh()
    toast.success(t('favorite.refreshed'))
  }

  if (!user.hasCookie || !user.data?.isLogin) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 p-8">
        <p className="text-muted-foreground text-center text-lg">
          {t('favorite.loginRequired')}
        </p>
      </div>
    )
  }

  return (
    <PageTemplate
      title={t('favorite.title')}
      bodyScroll
      scrollRef={setScrollEl}
      actions={
        selection.selectedKeys.length > 0 ? (
          <BatchQueueBar
            count={selection.selectedKeys.length}
            allSelected={selection.allSelected}
            onToggleAll={selection.toggleAll}
            onAdd={handleAdd}
            onRemove={() =>
              setPendingRemove(videos.filter((v) => selection.isSelected(v.id)))
            }
          />
        ) : (
          <>
            <div className="flex flex-1 items-center gap-2">
              <FolderSelector
                folders={folders}
                selectedId={selectedFolderId}
                onSelect={(id) => {
                  // Why: switching folders restarts with no selection rather
                  // than carrying it over via the key filter (issue #1064).
                  selection.clear()
                  selectFolder(id)
                }}
                loading={foldersLoading}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                data-testid="favorite-refresh"
                onClick={handleRefresh}
                disabled={loading || !selectedFolderId}
              >
                <RefreshCw size={18} />
                <span className="hidden md:inline">
                  {t('favorite.refresh')}
                </span>
              </Button>
            </div>
          </>
        )
      }
    >
      <FavoriteList
        videos={videos}
        loading={loading}
        foldersLoading={foldersLoading}
        hasMore={hasMore}
        onLoadMore={loadMore}
        onDownload={onDownload}
        scrollParent={scrollEl}
        selected={selected}
        onToggle={(v) => selection.toggle(v.id)}
        onRemove={(v) => setPendingRemove([v])}
        onPreview={setPreview}
      />
      {confirmDialog}
      <VideoPreviewDialog entry={preview} onClose={() => setPreview(null)} />
      {pendingRemove && (
        <BatchQueueConfirmDialog
          count={pendingRemove.length}
          title={t('favorite.removeConfirmTitle')}
          body={t('favorite.removeConfirmBody', {
            count: pendingRemove.length,
            folder: folderTitle ?? '',
          })}
          confirmLabel={t('favorite.removeConfirmAction')}
          onCancel={() => setPendingRemove(null)}
          onConfirm={() => void confirmRemove()}
        />
      )}
    </PageTemplate>
  )
}

export default FavoriteContent
