import { DownloadDockShell } from '@/features/video'
import { formatDuration } from '@/features/video-search/lib/formatDuration'
import DownloadButton from '@/features/video/ui/DownloadButton'
import { useTranslation } from 'react-i18next'

/**
 * Bottom dock of the loaded page: selection summary (selected parts and
 * their total duration) on the left, the existing `DownloadButton` on the
 * right — its disabled/tooltip logic stays single-sourced.
 *
 * Rendered as a flex sibling BELOW the page scroller (never inside it), so
 * both stay reachable without scrolling.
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

  return (
    <DownloadDockShell
      data-download-dock
      hasSelection={selectedCount > 0}
      summary={
        <span className="col-start-1 min-w-0 truncate text-sm font-semibold">
          {t('search.selected_count', { count: selectedCount })}
          <small className="text-muted-foreground ml-1.5 font-normal">
            {t('search.total_duration', {
              duration: formatDuration(totalSeconds),
            })}
          </small>
        </span>
      }
      action={<DownloadButton />}
    />
  )
}

export default DownloadDock
