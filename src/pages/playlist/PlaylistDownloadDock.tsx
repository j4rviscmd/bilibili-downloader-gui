import { DownloadCtaButton, DownloadDockShell } from '@/features/video'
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
    <DownloadDockShell
      data-testid="playlist-download-dock"
      hasSelection={hasSelection}
      summary={
        <span
          data-testid="batch-queue-bar"
          className="col-start-1 flex min-w-0 items-center gap-2 text-sm font-semibold"
        >
          <span className="truncate">
            {t(countKey, { videos: videoCount, files: fileCount })}
          </span>
        </span>
      }
      action={
        <DownloadCtaButton
          data-testid="batch-queue-add"
          onClick={onAdd}
          label={t('actions.download')}
        />
      }
    />
  )
}

export default PlaylistDownloadDock
