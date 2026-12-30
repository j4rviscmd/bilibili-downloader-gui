import { Checkbox } from '@/components/ui/checkbox'
import { FavoriteButton } from '@/features/favorite'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { Button } from '@/shared/ui/button'
import { ThumbImage } from '@/shared/ui/ThumbImage'
import { toast } from '@/shared/ui/toast'
import { Check, Copy, Download, Play } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  calculateProgress,
  formatDurationShort,
  formatRelativeTime,
} from '../lib/utils'
import type { WatchHistoryEntry } from '../types'

type Props = {
  /** Watch history entry to display */
  entry: WatchHistoryEntry
  /** Callback when user clicks download button */
  onDownload: (entry: WatchHistoryEntry) => void
  /** Whether the download button should be disabled */
  disabled?: boolean
  selected?: boolean
  onToggle?: () => void
  onPreview?: () => void
}

/**
 * Displays a single watch history entry with thumbnail, progress,
 * metadata, and download button.
 */
export function WatchHistoryItem({
  entry,
  onDownload,
  disabled,
  selected,
  onToggle,
  onPreview,
}: Props) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const progressPercent = calculateProgress(entry.progress, entry.duration)

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(entry.url)
      setCopied(true)
      toast.success(t('history.copySuccess'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t('history.copyFailed'))
    }
  }

  return (
    <div
      data-testid="watch-history-row"
      data-bvid={entry.bvid}
      className="border-border hover:bg-accent/50 flex items-center gap-3 rounded-lg border p-3"
    >
      {onToggle && (
        <Checkbox
          className="shrink-0"
          checked={selected ?? false}
          onCheckedChange={onToggle}
          aria-label={t('batchQueue.select_item', { title: entry.title })}
          data-testid="batch-select"
        />
      )}
      {/* Why: landscape (aspect-video) thumb at a fixed h-20 keeps the former size-20 square's 80px height, so row heights in WatchHistoryList's Virtuoso list (and its infinite-scroll paging) are unchanged. */}
      <div className="group/thumb relative aspect-video h-20 shrink-0 overflow-hidden rounded select-none">
        <ThumbImage
          src={entry.cover}
          alt={entry.title}
          className="size-full object-cover"
          draggable={false}
          referrerPolicy="no-referrer"
        />
        <div className="absolute right-0.5 bottom-1 rounded bg-black/60 px-1 text-xs text-white">
          {formatDurationShort(entry.duration)}
        </div>
        <div className="absolute right-0 bottom-0 left-0 h-1.5 bg-black/60">
          <div
            className="h-full bg-gradient-to-r from-pink-500 to-red-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        {onPreview && (
          <button
            type="button"
            data-testid="thumb-preview"
            onClick={onPreview}
            aria-label={t('videoSearch.previewPlay')}
            className="focus-visible:ring-ring/50 absolute inset-0 flex items-center justify-center rounded bg-black/0 text-white opacity-0 transition outline-none group-hover/thumb:bg-black/40 group-hover/thumb:opacity-100 focus-visible:bg-black/40 focus-visible:opacity-100 focus-visible:ring-[3px]"
          >
            <Play className="size-6 fill-current drop-shadow" aria-hidden />
          </button>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="truncate font-semibold select-text">{entry.title}</h3>

        <div className="flex items-center gap-2 text-xs">
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:bg-muted size-6 shrink-0"
            onClick={handleCopyUrl}
            title={t('history.copyUrl')}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </Button>
          <a
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-primary truncate select-text"
          >
            {entry.url}
          </a>
        </div>

        <span className="text-muted-foreground text-xs">
          {formatRelativeTime(entry.viewAt)}
        </span>
      </div>

      {entry.aid > 0 && <FavoriteButton aid={entry.aid} variant="icon" />}
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button
                variant="default"
                size="sm"
                onClick={() => onDownload(entry)}
                disabled={disabled}
              >
                <Download size={16} />
                {t('watchHistory.download')}
              </Button>
            </span>
          </TooltipTrigger>
          {disabled && (
            <TooltipContent side="top" arrow>
              {t('video.download_in_progress')}
            </TooltipContent>
          )}
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}
