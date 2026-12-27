import { DownloadShortcutHint } from '@/features/video'
import { Button } from '@/shared/ui/button'
import { Download } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

export function PlaylistDownloadDock({
  videoCount,
  fileCount,
  wholeVideos,
  onAdd,
}: {
  videoCount: number
  fileCount: number
  wholeVideos: boolean
  onAdd: () => void
}) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const active = pathname === '/playlist'
  const hasSelection = fileCount > 0
  // Why: a window-wide listener must claim Ctrl+Enter only while this page
  // is visible — /search's DownloadButton stays mounted (display:none)
  // holding the same chord (issue #1065).
  useEffect(() => {
    if (!active) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !event.ctrlKey) return
      event.preventDefault()
      if (hasSelection) onAdd()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [active, hasSelection, onAdd])
  const countKey = wholeVideos
    ? 'playlist.selected_files_at_least'
    : 'playlist.selected_files'
  return (
    <div
      data-testid="playlist-download-dock"
      className="bg-card/90 grid h-16 flex-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 border-t px-4 backdrop-blur sm:px-6"
    >
      {hasSelection ? (
        <span
          data-testid="batch-queue-bar"
          className="col-start-1 flex min-w-0 items-center gap-2 text-sm font-semibold"
        >
          <span className="truncate">
            {t(countKey, { videos: videoCount, files: fileCount })}
          </span>
        </span>
      ) : (
        <span className="text-muted-foreground col-start-1 flex min-w-0 items-center gap-2 text-xs font-normal">
          {t('video.no_parts_selected')}
        </span>
      )}
      {hasSelection && (
        <div className="col-start-2 flex justify-end">
          <Button
            size="sm"
            data-testid="batch-queue-add"
            onClick={onAdd}
            className="bg-brand-strong text-brand-foreground hover:bg-brand-strong/90 h-auto gap-2 py-2"
          >
            <Download size={20} aria-hidden className="size-5 shrink-0" />
            <span className="flex flex-col items-center gap-1">
              <span className="leading-none">
                {t('batchQueue.add_to_queue')}
              </span>
              <DownloadShortcutHint />
            </span>
          </Button>
        </div>
      )}
    </div>
  )
}

export default PlaylistDownloadDock
