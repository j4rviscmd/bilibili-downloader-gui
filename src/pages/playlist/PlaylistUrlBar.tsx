import { expandShortUrl } from '@/features/video/api/expandShortUrl'
import { buildVideoFormSchema1 } from '@/features/video/lib/formSchema'
import { extractContentId } from '@/features/video/lib/utils'
import { extractPlaylistRef } from '@/shared/lib/playlistUrl'
import { Link2, Loader2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const isShortUrl = (url: string) => {
  try {
    return /^b23\.tv$/i.test(new URL(url).hostname)
  } catch {
    return false
  }
}

export function PlaylistUrlBar({
  initialUrl,
  active,
  onOpenPlaylist,
  onOpenVideo,
}: {
  initialUrl: string | null
  active: boolean
  onOpenPlaylist: (url: string) => void
  onOpenVideo: (url: string) => void
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initialUrl ?? '')
  const [error, setError] = useState<string | null>(null)
  const [expanding, setExpanding] = useState(false)
  const activeRef = useRef(active)
  activeRef.current = active

  useEffect(() => {
    setValue(initialUrl ?? '')
    setError(null)
  }, [initialUrl])

  const open = async (raw: string) => {
    const url = raw.trim()
    if (!url || expanding) return
    const result = buildVideoFormSchema1(t).safeParse({ url })
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? null)
      return
    }
    setError(null)
    let resolved = url
    if (isShortUrl(resolved)) {
      setExpanding(true)
      try {
        resolved = await expandShortUrl(resolved)
      } catch {
        setError(t('validation.video.url.short_url_expand_failed'))
        return
      } finally {
        setExpanding(false)
      }
    }
    if (!activeRef.current) return
    if (extractPlaylistRef(resolved)) onOpenPlaylist(resolved)
    else if (extractContentId(resolved)) onOpenVideo(resolved)
    else setError(t('validation.video.url.format'))
  }

  return (
    <div className="bg-background sticky top-0 z-20 mx-auto w-full max-w-[104rem] border-b px-4 py-2.5 sm:px-6">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void open(value)
        }}
        className="bg-card border-border focus-within:border-brand-strong focus-within:ring-brand-strong/35 flex items-center gap-2.5 rounded-[10px] border px-2.5 py-1 transition-all focus-within:ring-3"
      >
        <Link2 className="text-muted-foreground size-4 shrink-0" aria-hidden />
        <input
          id="playlist-url"
          name="playlist-url"
          type="url"
          autoComplete="off"
          aria-label={t('search.url_label')}
          aria-invalid={error ? true : undefined}
          placeholder={t('playlist.paste_hint')}
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError(null)
          }}
          className="placeholder:text-muted-foreground h-9 min-w-0 flex-1 rounded-none bg-transparent px-0 py-1.5 text-[14.5px] outline-none"
        />
        {expanding ? (
          <Loader2
            className="text-muted-foreground size-4 shrink-0 animate-spin"
            aria-hidden
          />
        ) : value ? (
          <button
            type="button"
            data-testid="playlist-clear-url"
            aria-label={t('search.clear_url')}
            onClick={() => {
              setValue('')
              setError(null)
            }}
            className="text-muted-foreground hover:bg-muted hover:text-foreground flex size-8 shrink-0 items-center justify-center rounded-full transition-colors"
          >
            <X className="size-4" />
          </button>
        ) : null}
        <button
          type="submit"
          data-testid="playlist-url-submit"
          className="bg-brand-strong text-brand-foreground inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold transition-opacity hover:opacity-90"
        >
          {t('search.fetch_cta')}
        </button>
      </form>
      {error && (
        <p role="alert" className="text-destructive mt-1 px-1 text-sm">
          {error}
        </p>
      )}
    </div>
  )
}
