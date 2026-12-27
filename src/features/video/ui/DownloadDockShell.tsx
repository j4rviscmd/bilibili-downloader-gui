import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type DownloadDockShellProps = Omit<
  ComponentProps<'div'>,
  'children' | 'className'
> & {
  hasSelection: boolean
  summary: ReactNode
  action: ReactNode
}

/**
 * Shared frame of the two download docks (the URL page's `DownloadDock`
 * and the playlist page's `PlaylistDownloadDock`): a two-column grid with
 * the selection summary in the left column and the download CTA in the
 * right one.
 *
 * The height is fixed: the hint (nothing selected) and the CTA row (1+
 * selected) must occupy the same box, otherwise the page scroller above
 * would resize on every selection change. The hint uses the existing
 * `video.no_parts_selected` copy.
 */
export function DownloadDockShell({
  hasSelection,
  summary,
  action,
  ...props
}: DownloadDockShellProps) {
  const { t } = useTranslation()
  return (
    // Why: h-12 (slimmed from h-16) so the dock content sits on the same
    // line as the sidebar collapse toggle pinned at the viewport bottom
    // (asserted by e2e-tests/local/parts-list.local.e2e.ts).
    <div
      {...props}
      className="bg-card/90 grid h-12 flex-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 border-t px-4 backdrop-blur sm:px-6"
    >
      {hasSelection ? (
        summary
      ) : (
        <span className="text-muted-foreground col-start-1 min-w-0 truncate text-xs font-normal">
          {t('video.no_parts_selected')}
        </span>
      )}
      {hasSelection && (
        <div className="col-start-2 flex justify-end">{action}</div>
      )}
    </div>
  )
}
