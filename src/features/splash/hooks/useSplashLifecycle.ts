import { invoke } from '@tauri-apps/api/core'
import { useCallback, useEffect, useRef, useState } from 'react'

import { FADE_DURATION_MS, FADE_END_EVENT_GRACE_MS } from '../lib/constants'

/** Represents the current visual state of the splash screen. */
type SplashPhase = 'active' | 'fading' | 'done'

/** Return value of {@link useSplashLifecycle}. */
interface SplashLifecycle {
  /** Current visual phase of the splash screen. */
  phase: SplashPhase
  /** Callback to invoke when the CSS fade-out transition finishes. */
  onFadeComplete: () => void
}

/**
 * Drives the standalone splash window lifecycle.
 *
 * The splash is its own borderless window (a separate webview from main), so
 * it cannot share Redux state with the main window. Instead it:
 * 1. invokes the backend `initialize` command (the real step sequence lands
 *    in Phase B-2; currently a skeleton that returns immediately),
 * 2. fades out, then on fade completion invokes `finish_splash`, which closes
 *    the splash and creates the main window.
 *
 * The window's native theme is set by the Rust side at creation from
 * settings.json (see create_splash_window), so no theme lock is needed here.
 */
export function useSplashLifecycle(enabled = true): SplashLifecycle {
  const [phase, setPhase] = useState<SplashPhase>('active')
  const disposedRef = useRef(false)

  useEffect(() => {
    if (!enabled) return
    disposedRef.current = false

    const run = async () => {
      await invoke('initialize').catch(() => {})
      if (disposedRef.current) return

      // Why: no minimum display floor here — MIN_DISPLAY_MS was removed
      // together with the skipSplashAnimation setting so the splash lasts
      // exactly as long as the real init work; a brief splash on fast
      // startups is intended behavior, not a bug (asserted in
      // useSplashLifecycle.test.tsx).
      setPhase('fading')
    }

    run()

    return () => {
      disposedRef.current = true
    }
  }, [enabled])

  const onFadeComplete = useCallback(() => {
    setPhase('done')
  }, [])

  // Why: transitionend alone gated done before — CSS transitions never
  // progress while the splash window isn't drawn (display asleep/locked),
  // so finish_splash never ran and the main window never appeared
  // (overnight local E2E: `Window "main" did not appear within 180s`,
  // issue #1059). The onTransitionEnd path stays primary; this timer only
  // backstops a lost event, and a late duplicate call is a no-op
  // (same-value setPhase), so finish_splash still fires exactly once.
  useEffect(() => {
    if (phase !== 'fading') return
    const fallback = setTimeout(
      onFadeComplete,
      FADE_DURATION_MS + FADE_END_EVENT_GRACE_MS,
    )
    return () => clearTimeout(fallback)
  }, [phase, onFadeComplete])

  // Close the splash and create the main window once the splash is done.
  useEffect(() => {
    if (phase !== 'done') return
    invoke('finish_splash').catch(() => {})
  }, [phase])

  return { phase, onFadeComplete }
}
