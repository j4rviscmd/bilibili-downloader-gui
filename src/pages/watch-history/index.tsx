import { useSelector } from '@/app/store'
import { VideoPreviewDialog, type PreviewTarget } from '@/features/video-search'
import type { WatchHistoryEntry } from '@/features/watch-history'
import {
  useWatchHistory,
  WatchHistoryFilters,
  WatchHistoryList,
  WatchHistorySearch,
} from '@/features/watch-history'
import { useAddBatchToQueue } from '@/shared/hooks/useAddBatchToQueue'
import { useListSelection } from '@/shared/hooks/useListSelection'
import { usePageTitle } from '@/shared/hooks/usePageTitle'
import { usePendingDownload } from '@/shared/hooks/usePendingDownload'
import { PageTemplate } from '@/shared/layout'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { BatchQueueBar } from '@/shared/ui/BatchQueueBar'
import { Button } from '@/shared/ui/button'
import { toast } from '@/shared/ui/toast'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

/**
 * Watch history page content component.
 *
 * This is the content portion of the watch history page without the layout wrapper.
 * It should be rendered inside a PageLayoutShell or similar layout.
 *
 * Displays the user's Bilibili watch history with search and filter
 * capabilities. Requires login to access. Provides direct navigation
 * to download selected videos from the history.
 *
 * @example
 * ```tsx
 * // Inside PersistentPageLayout
 * <WatchHistoryContent />
 * ```
 */
export function WatchHistoryContent() {
  const { t } = useTranslation()
  // Why a state (not a ref): Virtuoso's customScrollParent needs the
  // element as a prop, so the ref callback is a setState that re-renders
  // the list once PageTemplate's scroll container mounts.
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null)
  const [preview, setPreview] = useState<PreviewTarget | null>(null)
  const user = useSelector((state) => state.user)
  const handleDownload = usePendingDownload()

  const {
    entries,
    loading,
    loadingMore,
    cursor,
    error,
    searchQuery,
    dateFilter,
    fetchInitial,
    fetchMore,
    refresh,
    setSearch,
    setDate,
  } = useWatchHistory()

  const { pathname } = useLocation()
  // Why: watch history can hold several parts of the same video, so the
  // selection key needs cid as well as bvid (issue #1055).
  const keys = useMemo(
    () => entries.map((e) => `${e.bvid}:${e.cid}`),
    [entries],
  )
  const selection = useListSelection(keys, pathname === '/watch-history')
  const selected = useMemo(
    () => new Set(selection.selectedKeys),
    [selection.selectedKeys],
  )
  const { add: addBatch, confirmDialog } = useAddBatchToQueue()

  const isLoggedIn = Boolean(user.hasCookie && user.data?.isLogin)

  usePageTitle('watchHistory.title')

  useEffect(() => {
    if (isLoggedIn) {
      fetchInitial()
    }
  }, [isLoggedIn, fetchInitial])

  /**
   * Handles download request for a watch history entry.
   *
   * Sets the entry as pending download and navigates to the home page
   * where the actual download flow continues.
   *
   * @param entry - The watch history entry to download
   */
  const onDownload = (entry: WatchHistoryEntry) => {
    handleDownload(entry.bvid, entry.cid, entry.page)
  }

  /**
   * Handles manual refresh of watch history.
   *
   * Triggers a fresh data fetch and displays a success toast.
   */
  const handleRefresh = () => {
    refresh()
    toast.success(t('watchHistory.refreshed'))
  }
  const handleAdd = async () => {
    const added = await addBatch(
      entries
        .filter((e) => selection.isSelected(`${e.bvid}:${e.cid}`))
        .map((e) => ({
          videoId: e.bvid,
          page: e.page,
          cid: e.cid,
          title: e.title,
          thumbnailUrl: e.cover,
        })),
    )
    if (added) selection.clear()
  }

  if (!isLoggedIn) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-muted-foreground">
          {t('watchHistory.loginRequired')}
        </p>
      </div>
    )
  }

  return (
    <PageTemplate
      title={t('watchHistory.title')}
      bodyScroll
      scrollRef={setScrollEl}
      actions={
        selection.selectedKeys.length > 0 ? (
          <BatchQueueBar
            count={selection.selectedKeys.length}
            allSelected={selection.allSelected}
            onToggleAll={selection.toggleAll}
            onAdd={handleAdd}
          />
        ) : (
          <>
            <div className="flex flex-1 items-center gap-2">
              <WatchHistorySearch value={searchQuery} onChange={setSearch} />
              <WatchHistoryFilters value={dateFilter} onChange={setDate} />
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={loading}
              >
                <RefreshCw size={18} />
                <span className="hidden md:inline">
                  {t('watchHistory.refresh')}
                </span>
              </Button>
            </div>
          </>
        )
      }
    >
      {/* Error */}
      {/* Why: render OUTSIDE the virtualized list so the Alert is a
          sibling, not a list item (commit 1c6b98f, watch-history refresh
          feature). */}
      {error && (
        <Alert variant="destructive" className="my-3">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="select-text">{error}</AlertDescription>
        </Alert>
      )}

      {/* List */}
      <WatchHistoryList
        entries={entries}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={!!cursor && !cursor.isEnd}
        onLoadMore={fetchMore}
        onDownload={onDownload}
        scrollParent={scrollEl}
        selected={selected}
        onToggle={(e) => selection.toggle(`${e.bvid}:${e.cid}`)}
        onPreview={setPreview}
      />
      {confirmDialog}
      <VideoPreviewDialog entry={preview} onClose={() => setPreview(null)} />
    </PageTemplate>
  )
}

export default WatchHistoryContent
