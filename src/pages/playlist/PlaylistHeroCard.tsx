import type { Playlist } from '@/features/playlist'
import { formatDate } from '@/features/video-search/lib/formatDate'
import { formatDuration } from '@/features/video-search/lib/formatDuration'
import { buildPlaylistUrl } from '@/shared/lib/playlistUrl'
import { ThumbImage } from '@/shared/ui/ThumbImage'
import { openUrl } from '@tauri-apps/plugin-opener'
import { ExternalLink, Layers } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function PlaylistHeroCard({ playlist }: { playlist: Playlist }) {
  const { t } = useTranslation()
  // Why: only loaded pages contribute to totalSeconds, so upload lists hide
  // the duration rather than show a partial total (PlaylistHeroCard.test.tsx).
  const totalSeconds = playlist.videos.reduce((s, v) => s + v.duration, 0)
  const kindKey = `playlist.kind_${playlist.kind}`
  const browserUrl =
    playlist.kind === 'space'
      ? `https://space.bilibili.com/${playlist.id}/video`
      : buildPlaylistUrl(
          { id: playlist.id, mid: playlist.owner?.mid },
          playlist.videos[0]?.bvid,
        )

  return (
    <section
      data-testid="playlist-hero"
      className="bg-card flex gap-4 rounded-xl border p-4 shadow-sm"
    >
      <div className="bg-muted relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg md:w-62">
        {playlist.cover && (
          <ThumbImage
            src={playlist.cover}
            alt={playlist.title}
            className="block h-full w-full object-cover"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 className="px-0.5 text-base leading-snug font-bold tracking-tight">
          {playlist.title}
        </h2>
        {playlist.owner && (
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 px-0.5 text-xs">
            <ThumbImage
              src={playlist.owner.face}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="size-5.5 rounded-full object-cover"
              showIcon={false}
            />
            <span className="text-foreground font-semibold">
              {playlist.owner.name}
            </span>
            {playlist.pubdate != null && (
              <>
                <span aria-hidden>·</span>
                <span>{formatDate(playlist.pubdate)}</span>
              </>
            )}
          </div>
        )}
        {playlist.description && (
          <p className="text-muted-foreground line-clamp-2 px-0.5 text-xs">
            {playlist.description}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5 px-0.5">
          <span className="text-brand-strong bg-brand-strong/10 dark:text-brand inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
            <Layers className="size-3" aria-hidden />
            {t(kindKey)}
          </span>
          <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
            {t('playlist.video_count', {
              count:
                playlist.nextPage != null
                  ? playlist.total
                  : playlist.videos.length,
            })}
          </span>
          {playlist.kind !== 'space' && (
            <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
              {t('playlist.total_duration', {
                duration: formatDuration(totalSeconds),
              })}
            </span>
          )}
        </div>
        <div className="mt-auto flex gap-2 px-0.5">
          <button
            type="button"
            onClick={() => void openUrl(browserUrl)}
            className="bg-card hover:bg-muted inline-flex min-h-8.5 items-center gap-1.5 rounded-lg border px-2.75 py-1.5 text-xs font-medium transition-colors"
          >
            <ExternalLink className="size-3.5" aria-hidden />
            {t('search.open_in_browser')}
          </button>
        </div>
      </div>
    </section>
  )
}

export default PlaylistHeroCard
