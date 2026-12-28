import { Checkbox } from '@/components/ui/checkbox'
import { FavoriteButton } from '@/features/favorite'
import type { PlaylistVideo } from '@/features/playlist'
import { formatDate } from '@/features/video-search/lib/formatDate'
import { formatDuration } from '@/features/video-search/lib/formatDuration'
import { cn } from '@/lib/utils'
import { ThumbImage } from '@/shared/ui/ThumbImage'
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Loader2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

const COLLAPSED_PART_ROWS = 8

const badgeClass =
  'bg-card border-border hover:bg-muted inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold tabular-nums transition-colors disabled:opacity-60'

export function PlaylistVideoItem({
  video,
  expanded,
  selectedPages,
  partsStatus,
  showAll,
  onToggleVideo,
  onToggleExpanded,
  onTogglePart,
  onToggleShowAll,
  onOpenInSearch,
}: {
  video: PlaylistVideo
  expanded: boolean
  selectedPages: ReadonlySet<number> | 'all'
  partsStatus?: 'loading' | 'error'
  showAll: boolean
  onToggleVideo: (bvid: string) => void
  onToggleExpanded: (bvid: string) => void
  onTogglePart: (bvid: string, page: number) => void
  onToggleShowAll: (bvid: string) => void
  onOpenInSearch: (bvid: string) => void
}) {
  const { t } = useTranslation()
  const whole = selectedPages === 'all'
  const selectedCount = whole ? (video.partCount ?? 1) : selectedPages.size
  const checked = whole
    ? true
    : selectedCount === 0
      ? false
      : video.partCount != null && selectedCount >= video.partCount
        ? true
        : 'indeterminate'
  const parts = video.parts
  const visibleParts =
    parts && (showAll ? parts : parts.slice(0, COLLAPSED_PART_ROWS))
  const rest = parts ? parts.length - (visibleParts?.length ?? 0) : 0

  return (
    <div
      data-testid="playlist-video"
      data-video-id={video.bvid}
      className={cn(
        'bg-card rounded-lg border',
        selectedCount > 0 && 'border-brand-strong/45',
      )}
    >
      <div className="hover:bg-accent/50 flex items-center gap-3 rounded-lg p-3 transition-colors">
        <Checkbox
          className="shrink-0"
          checked={checked}
          onCheckedChange={() => onToggleVideo(video.bvid)}
          aria-label={t('batchQueue.select_item', { title: video.title })}
          data-testid="batch-select"
        />
        <div className="bg-muted relative flex aspect-video h-20 shrink-0 items-center justify-center overflow-hidden rounded">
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
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1 overflow-hidden">
          <h3 className="min-w-0 truncate font-semibold">{video.title}</h3>
          <div className="text-muted-foreground flex items-center gap-1 text-xs">
            {video.pubdate != null && (
              <>
                <span>{formatDate(video.pubdate)}</span>
                <span>·</span>
              </>
            )}
            <span>{t('playlist.plays', { count: video.viewCount ?? 0 })}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {video.aid > 0 && (
            <FavoriteButton
              aid={video.aid}
              variant="icon"
              className="text-muted-foreground hover:bg-muted hover:text-foreground size-7 rounded-md p-0 transition-colors"
            />
          )}
          {parts === null ? (
            <button
              type="button"
              data-testid="playlist-fetch-parts"
              disabled={partsStatus === 'loading'}
              onClick={() => onToggleExpanded(video.bvid)}
              title={
                partsStatus === 'error' ? t('playlist.parts_failed') : undefined
              }
              className={cn(
                badgeClass,
                'text-brand-strong bg-brand-strong/10 dark:text-brand border-transparent',
              )}
            >
              {partsStatus === 'loading' ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  {t('playlist.fetching_parts')}
                </>
              ) : partsStatus === 'error' ? (
                t('playlist.parts_failed')
              ) : (
                <>
                  {t('playlist.fetch_parts')}
                  <ChevronRight className="size-3.5" aria-hidden />
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              data-testid="playlist-toggle-parts"
              onClick={() => onToggleExpanded(video.bvid)}
              className={badgeClass}
            >
              {t('playlist.parts_count', { count: video.partCount ?? 0 })}
              {expanded ? (
                <ChevronUp className="size-3.5" aria-hidden />
              ) : (
                <ChevronDown className="size-3.5" aria-hidden />
              )}
            </button>
          )}
          <button
            type="button"
            data-testid="playlist-open-in-search"
            aria-label={t('playlist.open_in_search')}
            title={t('playlist.open_in_search')}
            onClick={() => onOpenInSearch(video.bvid)}
            className="text-muted-foreground hover:bg-muted hover:text-foreground flex size-8 items-center justify-center rounded-md transition-colors"
          >
            <ExternalLink className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      {expanded && visibleParts && (
        <div className="border-border/70 bg-muted/45 flex flex-col gap-0.5 rounded-b-lg border-t py-2 pr-3 pl-[182px]">
          {visibleParts.map((part) => {
            const on = whole || selectedPages.has(part.page)
            return (
              <div
                key={part.page}
                data-testid="playlist-part"
                onClick={() => onTogglePart(video.bvid, part.page)}
                className="hover:bg-accent/70 flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2"
              >
                <Checkbox
                  checked={on}
                  aria-label={`P${part.page} ${part.title}`}
                />
                <span className="text-muted-foreground w-9 text-xs font-semibold tabular-nums">
                  P{part.page}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px]">
                  {part.title}
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatDuration(part.duration)}
                </span>
              </div>
            )
          })}
          {rest > 0 && (
            <button
              type="button"
              data-testid="playlist-show-more-parts"
              onClick={() => onToggleShowAll(video.bvid)}
              className="text-brand-strong hover:bg-brand-strong/10 mt-0.5 ml-2 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium"
            >
              {t('playlist.show_more_parts', { count: rest })}
              <ChevronDown className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default PlaylistVideoItem
