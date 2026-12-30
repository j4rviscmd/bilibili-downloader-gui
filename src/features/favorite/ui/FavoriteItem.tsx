import { Checkbox } from '@/components/ui/checkbox'
import { buildVideoUrl } from '@/features/video/lib/utils'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { ThumbImage } from '@/shared/ui/ThumbImage'
import { toast } from '@/shared/ui/toast'
import { Check, Copy, Download, Play, StarOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDuration, formatPlayCount } from '../hooks/useFavorite'
import type { FavoriteVideo } from '../types'

/**
 * Props for the FavoriteItem component.
 */
type Props = {
  /** Favorite video data to display */
  video: FavoriteVideo
  /** Callback invoked when the download button is clicked */
  onDownload: (video: FavoriteVideo) => void
  /** Whether the download button should be disabled */
  disabled?: boolean
  selected?: boolean
  onToggle?: () => void
  /** Callback invoked when the remove-from-folder button is clicked */
  onRemove?: (video: FavoriteVideo) => void
  onPreview?: () => void
}

/**
 * Displays a single favorite video item with thumbnail, metadata, and download button.
 *
 * Shows video information including title, uploader, play count, and collect count.
 * Handles deleted videos with visual indication and disables interactions accordingly.
 *
 * @example
 * ```tsx
 * <FavoriteItem
 *   video={favoriteVideo}
 *   onDownload={(v) => handleDownload(v)}
 *   disabled={isDownloading}
 * />
 * ```
 */
function FavoriteItem({
  video,
  onDownload,
  disabled,
  selected,
  onToggle,
  onRemove,
  onPreview,
}: Props) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const isDeleted = video.attr !== 0
  // Why: the favorites API's `page` is the video's part count, not a target
  // part, so the row link opens P1 (references/bilibili-api-docs/docs/fav/list.md:105, issue #1055).
  const videoUrl = buildVideoUrl(video.bvid, 1)

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(videoUrl)
      setCopied(true)
      toast.success(t('history.copySuccess'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t('history.copyFailed'))
    }
  }

  return (
    <div
      data-testid="favorite-row"
      data-bvid={video.bvid}
      className={cn(
        'border-border hover:bg-accent/50 group flex items-center gap-3 rounded-lg border p-3 transition-colors',
        isDeleted && 'opacity-60',
      )}
    >
      {onToggle && (
        <Checkbox
          className="shrink-0"
          checked={selected ?? false}
          onCheckedChange={onToggle}
          aria-label={t('batchQueue.select_item', { title: video.title })}
          data-testid="batch-select"
        />
      )}
      {/* Why: landscape (aspect-video) thumb at a fixed h-20 keeps the former size-20 square's 80px height, so row heights in FavoriteList's Virtuoso list (and its infinite-scroll paging) are unchanged. */}
      <div className="bg-muted group/thumb relative flex aspect-video h-20 shrink-0 items-center justify-center overflow-hidden rounded">
        <ThumbImage
          src={video.cover}
          alt={video.title}
          className="size-full object-cover select-none"
          draggable={false}
          referrerPolicy="no-referrer"
        />
        <div className="absolute right-0.5 bottom-1 rounded bg-black/60 px-1 text-xs text-white">
          {formatDuration(video.duration)}
        </div>
        {onPreview && !isDeleted && (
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

      <div className="flex min-w-0 flex-1 flex-col gap-1 overflow-hidden">
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate font-semibold select-text">
            {video.title}
          </h3>
          {isDeleted && (
            <span className="bg-destructive/10 text-destructive rounded-full px-2 py-0.5 text-xs font-medium">
              <StarOff size={12} className="mr-1 inline" />
              {t('favorite.videoDeleted')}
            </span>
          )}
        </div>

        <div className="mt-1 flex items-center gap-2 text-xs">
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
            href={videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-primary truncate select-text"
          >
            {videoUrl}
          </a>
        </div>

        <div className="text-muted-foreground flex items-center gap-1 text-xs">
          <ThumbImage
            src={video.upper.face}
            alt={video.upper.name}
            className="mr-0.5 size-4 rounded-full object-cover"
            showIcon={false}
            referrerPolicy="no-referrer"
          />
          <Link
            to={`/playlist?url=${encodeURIComponent(`https://space.bilibili.com/${video.upper.mid}/video`)}`}
            className="hover:text-primary truncate"
          >
            {video.upper.name}
          </Link>
          <span>·</span>
          <span>
            {formatPlayCount(video.playCount)} {t('favorite.plays')}
          </span>
          <span>·</span>
          <span>
            {formatPlayCount(video.collectCount)} {t('favorite.collects')}
          </span>
        </div>
      </div>

      {onRemove && (
        <Button
          variant="ghost"
          size="icon"
          data-testid="favorite-remove"
          title={t('favorite.removeFromFolder')}
          aria-label={t('favorite.removeFromFolder')}
          className="text-muted-foreground hover:bg-muted size-8 shrink-0"
          onClick={() => onRemove(video)}
        >
          <StarOff size={16} aria-hidden />
        </Button>
      )}
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button
                variant="default"
                size="sm"
                onClick={() => onDownload(video)}
                disabled={disabled}
              >
                <Download size={16} />
                {t('favorite.download')}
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

export default FavoriteItem
