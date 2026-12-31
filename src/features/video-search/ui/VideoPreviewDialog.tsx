import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FavoriteAddButton } from '@/features/favorite'
import { buildVideoUrl } from '@/features/video/lib/utils'
import { usePendingDownload } from '@/shared/hooks/usePendingDownload'
import { logger } from '@/shared/lib/logger'
import { mapBackendError } from '@/shared/lib/mapBackendError'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { openUrl } from '@tauri-apps/plugin-opener'
import { Download, ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  closePreviewPlayer,
  openPreviewPlayer,
  pausePreviewPlayer,
  syncPreviewPlayer,
} from '../api/previewEmbed'
import type { PreviewTarget } from '../types'

/** Debounce for overlay syncs: the placeholder fires ResizeObserver
 * entries continuously while the dialog/window resizes, and every sync
 * is a set_bounds round-trip — coalesce a drag into occasional updates. */
const SYNC_DEBOUNCE_MS = 50

// Event the Rust backend emits when Esc is pressed inside the player
// webview (Windows relay; see handlers/preview_embed.rs). While the
// player holds keyboard focus the main webview never sees the key, so
// this is the only Esc path that works. Kept in sync with the
// `app.emit("preview:esc", ())` call on the Rust side.
const PREVIEW_ESC_EVENT = 'preview:esc'

/**
 * Preview dialog for one video target (keyword-search card or URL-search
 * part card), played by Bilibili's official video page.
 *
 * The video area is a black placeholder: the backend positions an
 * embedded child webview (the real www.bilibili.com video page,
 * first-party so the injected session cookies apply) exactly over its
 * rect, inside the main window — one OS window, so app switchers and
 * z-order follow the main app. Opening measures the rect after the
 * dialog layout settles, resizing keeps the overlay glued, closing
 * hides the overlay (its page is killed and the webview reused for
 * the next preview).
 */
export function VideoPreviewDialog({
  entry,
  onClose,
  showDownload = true,
}: {
  /** Target to preview; `null` keeps the dialog closed. */
  entry: PreviewTarget | null
  onClose: () => void
  /** Why hideable: the Download action hands off to the URL search page
   * (`usePendingDownload` navigates to /search) — meaningless there,
   * where the user already has the video's parts open. */
  showDownload?: boolean
}) {
  const { t } = useTranslation()
  const handleDownload = usePendingDownload()
  // The placeholder element as state (callback ref): the dialog's portal
  // can attach it a pass AFTER the effects run, and both overlay effects
  // need it — a plain ref would read null on the first pass.
  const [placeholderEl, setPlaceholderEl] = useState<HTMLDivElement | null>(
    null,
  )
  // Rejected open, as the raw backend string (null = no failure). Kept
  // raw rather than a boolean so the refused-video code can be told apart
  // from a local overlay failure (see errorText below).
  const [error, setError] = useState<string | null>(null)

  // Whether an entry has been previewed since mount — gates the close
  // call so an always-mounted dialog (entry starts null) does not fire a
  // pointless close command on every app start.
  const hadEntryRef = useRef(false)
  const openedRef = useRef(false)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  // Open/retarget the overlay once the dialog layout settles. Double
  // rAF waits out the open transition so the rect matches what the user
  // sees; a cancellation flag drops the pending open on rapid switches.
  useEffect(() => {
    if (!entry) {
      // Dialog closed: take the overlay down (also on unmount via the
      // mount-once effect below — this arm covers entry→null).
      if (hadEntryRef.current) {
        hadEntryRef.current = false
        openedRef.current = false
        void closePreviewPlayer().catch(() => {})
      }
      return
    }
    hadEntryRef.current = true
    setError(null)
    let cancelled = false
    const open = async () => {
      const el = placeholderEl
      if (!el) return
      const r = el.getBoundingClientRect()
      try {
        await openPreviewPlayer(
          entry.bvid,
          {
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
          },
          entry.page ?? 1,
        )
        // Why: the open may settle after the dialog closed or switched entries —
        // without this guard the stale settle would mark openedRef and sync the
        // old rect onto the overlay now showing the new entry (see the
        // settled-open race test in VideoPreviewDialog.test.tsx)
        if (cancelled) return
        openedRef.current = true
        const settled = el.getBoundingClientRect()
        void syncPreviewPlayer({
          x: settled.x,
          y: settled.y,
          width: settled.width,
          height: settled.height,
        }).catch(() => {})
      } catch (e) {
        // Why this shape: invoke rejects with a plain string for backend
        // ERR::* codes and an Error elsewhere (same normalization as
        // app/lib/invokeErrorHandler).
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      }
    }
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!cancelled) void open()
      }),
    )
    return () => {
      cancelled = true
      cancelAnimationFrame(id)
    }
  }, [entry, placeholderEl])

  // Keep the overlay glued to the placeholder on dialog/window layout
  // changes. Window moves need no sync: the overlay webview's bounds
  // are window-relative.
  useEffect(() => {
    // Why: jsdom ships no ResizeObserver (see MockResizeObserver in
    // VideoPreviewDialog.test.tsx) — feature-detect so a missing observer
    // cannot stop the dialog from mounting; the overlay just stops following.
    if (!entry || !placeholderEl || typeof ResizeObserver === 'undefined')
      return
    const el = placeholderEl
    let timer: number | undefined
    // Why: shared by both event sources so they feed one debounce timer —
    // one window resize can fire the observer and the viewport listener
    // together, and separate timers would sync twice (see the coalescing
    // test in VideoPreviewDialog.test.tsx).
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!openedRef.current) return
        const r = el.getBoundingClientRect()
        void syncPreviewPlayer({
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
        }).catch(() => {})
      }, SYNC_DEBOUNCE_MS)
    }
    const ro = new ResizeObserver(schedule)
    ro.observe(el)
    // Why a viewport resize listener alongside the observer: ResizeObserver
    // reports size changes only. While the dialog's size caps
    // (max-w-7xl / max-h-[75vh]) hold the placeholder at a constant size,
    // a main-window resize still recenters the dialog — the overlay used to
    // stay glued to the stale rect and render offset from the dialog. The
    // viewport resize event covers that position-only change.
    window.addEventListener('resize', schedule)
    return () => {
      window.clearTimeout(timer)
      ro.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [entry, placeholderEl])

  // Component unmount with a preview still open (page navigation while
  // the dialog is up): the entry→null arm above never runs.
  useEffect(
    () => () => {
      if (hadEntryRef.current) {
        hadEntryRef.current = false
        void closePreviewPlayer().catch(() => {})
      }
    },
    [],
  )

  // Esc pressed inside the player webview (Windows relay): keyboard
  // focus lives in the overlay while a preview plays, so Radix's own
  // Esc handling cannot fire — the backend relays the key as an event
  // and we close through the same onClose path. Registered only while
  // an entry is open; the ref keeps the latest onClose without
  // re-registering on parent re-renders.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!entry) return
    let unlisten: UnlistenFn | undefined
    listen(PREVIEW_ESC_EVENT, () => onCloseRef.current())
      .then((fn) => {
        unlisten = fn
      })
      .catch((e) =>
        logger.error(
          'VideoPreviewDialog: failed to register preview:esc listener',
          e,
        ),
      )
    return () => unlisten?.()
  }, [entry])

  // ERR::* code → message. Only the refused-video code gets preview-
  // specific text: the global video_not_found message ends with "check
  // the URL", which fits the URL-input page but not a search-result
  // entry — the view API refused the video itself (deleted / private /
  // region-restricted while the search index still lists it), so the URL
  // is fine. Everything else keeps the generic retry message: overlay
  // failures are local (missing main window, URL parse) and their code
  // alone would not tell the user anything actionable.
  // Why `!== null` and not a truthiness check: `error` is only ever set
  // from a catch, so an empty rejection message must still render
  // feedback instead of a silent black box.
  let errorText: string | null = null
  if (error !== null) {
    errorText =
      mapBackendError(error) === 'video.video_not_found'
        ? t('videoSearch.previewVideoUnavailable')
        : t('videoSearch.previewOpenFailed')
  }

  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {/* Why: the base DialogContent caps at sm:max-w-lg (512px); a video
          preview wants viewport-proportional width with a hard ceiling —
          85vw up to 7xl (1280px). The sm: override is required because
          twMerge treats plain and sm: variants as separate utilities. */}
      <DialogContent
        className="w-[85vw] max-w-7xl sm:max-w-7xl"
        onOpenAutoFocus={() => {
          returnFocusRef.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle className="line-clamp-1 pr-6 select-text">
            {entry?.title}
          </DialogTitle>
        </DialogHeader>
        {/* max-h keeps the 16:9 box inside short windows; 75vh lets the
            7xl box hit its full 16:9 height (~693px) on ≥924px-tall
            windows. The black stand-in defines the rect the backend
            positions the player window over (see preview_embed.rs). */}
        <div className="relative aspect-video max-h-[75vh] w-full overflow-hidden rounded-md bg-black">
          <div ref={setPlaceholderEl} className="h-full w-full" />
          {errorText && (
            <div
              role="alert"
              className="text-muted-foreground absolute inset-0 flex items-center justify-center p-4 text-center text-sm select-text"
            >
              {errorText}
            </div>
          )}
        </div>

        {/* Preview actions. Download closes first (same handoff route
            as clicking the card body — the URL search page with the
            bvid preloaded — and the overlay dies with the dialog);
            hidden on the URL search page itself, where that handoff
            would go nowhere. "Open in browser" keeps the dialog: the
            overlay is only paused, so the browser tab does not double
            the audio. */}
        <div className="flex items-center gap-2">
          {entry && entry.aid != null && entry.aid > 0 && (
            <FavoriteAddButton
              aid={entry.aid}
              className="bg-card hover:bg-muted min-h-8 gap-1.5 rounded-md border px-2.75 py-1.5 text-xs font-medium transition-colors"
            />
          )}
          <div className="ml-auto flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (!entry) return
                // Why: restores the pause-and-keep-open UX from #789; #821's overlay
                // rewrite lost the inline player's pause hook and regressed this
                // handoff to closing the whole dialog.
                // Fail soft: a lost overlay must not block the handoff.
                void pausePreviewPlayer().catch(() => {})
                openUrl(buildVideoUrl(entry.bvid, entry.page ?? 1)).catch(
                  (e) => {
                    logger.error(
                      'VideoPreviewDialog: failed to open video in browser',
                      e,
                    )
                  },
                )
              }}
            >
              <ExternalLink aria-hidden />
              {t('videoSearch.previewOpenInBrowser')}
            </Button>
            {showDownload && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (!entry) return
                  onClose()
                  handleDownload(entry.bvid, null, entry.page ?? 1)
                }}
              >
                <Download aria-hidden />
                {t('videoSearch.previewDownload')}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
