import { formatDuration } from '@/features/video-search/lib/formatDuration'
import DownloadButton from '@/features/video/ui/DownloadButton'
import { useTranslation } from 'react-i18next'

/**
 * Bottom dock of the loaded page, as a two-column grid: selection summary
 * (left, truncates) / download CTA (right).
 *
 * Rendered as a flex sibling BELOW the page scroller (never inside it), so
 * both stay reachable without scrolling. The height is fixed: the hint
 * (nothing selected) and the CTA row (1+ selected) must occupy the same
 * box, otherwise the scroller would resize on every selection change.
 *
 * The CTA is the existing `DownloadButton` — its disabled/tooltip logic
 * stays single-sourced. The hint replaces only the summary text, using the
 * existing `video.no_parts_selected` copy.
 *
 * @example
 * ```tsx
 * <DownloadDock
 *   selectedCount={selectedCount}
 *   totalSeconds={totalSeconds}
 * />
 * ```
 */
export function DownloadDock({
  selectedCount,
  totalSeconds,
}: {
  selectedCount: number
  totalSeconds: number
}) {
  const { t } = useTranslation()
  const hasSelection = selectedCount > 0

  return (
    <div
      data-download-dock
      className="bg-card/90 grid h-16 flex-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 border-t px-4 backdrop-blur sm:px-6"
    >
      {hasSelection ? (
        <span className="col-start-1 min-w-0 truncate text-sm font-semibold">
          {t('search.selected_count', { count: selectedCount })}
          <small className="text-muted-foreground ml-1.5 font-normal">
            {t('search.total_duration', {
              duration: formatDuration(totalSeconds),
            })}
          </small>
        </span>
      ) : (
        <span className="text-muted-foreground col-start-1 min-w-0 truncate text-xs font-normal">
          {t('video.no_parts_selected')}
        </span>
      )}
      {hasSelection && (
        <div className="col-start-2 flex justify-end">
          <DownloadButton />
        </div>
      )}
    </div>
  )
}

export default DownloadDock
