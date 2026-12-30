import type { PreviewTarget } from '@/features/video-search'
import { useTranslation } from 'react-i18next'
import { Virtuoso } from 'react-virtuoso'
import { extractPageFromUrl } from '../lib/extractPageFromUrl'
import type { HistoryEntry } from '../model/historySlice'
import HistoryItem from './HistoryItem'

/** Approximate height of each HistoryItem in pixels (for virtual scrolling). */
const DEFAULT_ITEM_HEIGHT = 120

/** Props for the HistoryList component. */
type Props = {
  /** Array of history entries to display. */
  entries: HistoryEntry[]
  /** Whether the list is currently loading. */
  loading: boolean
  /** Callback invoked when the user requests to delete an entry. */
  onDelete: (id: string) => void
  /** Optional callback invoked when the user requests to download an entry. */
  onDownload?: (entry: HistoryEntry) => void
  /** Whether download buttons should be disabled. */
  disabled?: boolean
  selected?: ReadonlySet<string>
  onToggle?: (entry: HistoryEntry) => void
  onPreview?: (target: PreviewTarget) => void
}

/** Empty state icon component. Displays an icon representing no history entries. */
const EmptyStateIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="64"
    height="64"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="opacity-20"
  >
    <path d="M3 3h18M21 3v5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v5M21 21v-5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v5M3 8h18M12 3v18" />
  </svg>
)

/**
 * History list component with loading, empty state, and virtual scrolling.
 * Shows download button for entries with bvid.
 */
function HistoryList({
  entries,
  loading,
  onDelete,
  onDownload,
  disabled,
  selected,
  onToggle,
  onPreview,
}: Props) {
  const { t } = useTranslation()

  // Loading state - shows animated text. Only for the initial load: a
  // refresh with entries already on screen (e.g. re-fetch when the history
  // page becomes visible again, issue #560) must keep the Virtuoso mounted,
  // otherwise the list remounts and the scroll position resets to the top.
  if (loading && entries.length === 0) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-muted-foreground animate-pulse">
          {t('init.initializing')}
        </div>
      </div>
    )
  }

  // Empty state - shows icon and message when no entries exist
  if (entries.length === 0) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 p-8">
        <div className="text-muted-foreground/60 flex size-32 items-center justify-center">
          <EmptyStateIcon />
        </div>
        <p className="text-muted-foreground text-center text-lg">
          {t('history.empty')}
        </p>
      </div>
    )
  }

  // Virtualized list for efficient rendering of large datasets
  return (
    <Virtuoso
      style={{ height: '100%' }}
      data={entries}
      itemContent={(_index, entry) => {
        const bvid = entry.bvid
        return (
          // Why: pr-3 reserves space so the Virtuoso scrollbar gutter does not overlap the right-aligned action buttons on each HistoryItem.
          <div key={entry.id} className="py-1 pr-3">
            <HistoryItem
              entry={entry}
              onDelete={() => onDelete(entry.id)}
              onDownload={onDownload ? () => onDownload(entry) : undefined}
              disabled={disabled}
              selected={selected?.has(entry.id)}
              onToggle={
                onToggle && entry.bvid ? () => onToggle(entry) : undefined
              }
              onPreview={
                onPreview && bvid
                  ? () =>
                      onPreview({
                        bvid,
                        title: entry.title,
                        page: extractPageFromUrl(entry.url),
                      })
                  : undefined
              }
            />
          </div>
        )
      }}
      defaultItemHeight={DEFAULT_ITEM_HEIGHT}
    />
  )
}

export default HistoryList
