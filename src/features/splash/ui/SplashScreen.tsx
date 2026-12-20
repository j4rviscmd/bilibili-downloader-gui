import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/shared/lib/utils'

import {
  FADE_DURATION_MS,
  SPLASH_DOM_COLORS,
  splashBackgroundCss,
  splashDomColor,
  type SplashPreset,
} from '../lib/constants'

import { useSplashLifecycle } from '../hooks/useSplashLifecycle'
import { useThreeScene } from '../hooks/useThreeScene'
import { SetupLanguage } from './SetupLanguage'

/**
 * Standalone splash window content (Discord-style).
 *
 * Renders inside the borderless, fixed-size, centered window created by the
 * Rust `create_splash_window`. The whole surface (including the Three.js
 * canvas) is draggable via `data-tauri-drag-region`. Shows the Three.js
 * animation + title, and at the bottom:
 * - a small "what's happening now" label (driven by `init_step` events)
 * - a determinate progress bar that appears only during ffmpeg download
 *   (driven by `progress` events whose downloadId === "ffmpeg-install")
 *
 * On fade completion `useSplashLifecycle` invokes `finish_splash`, which
 * closes this window and creates the main window.
 *
 * Theme: the Rust side appends `?theme=dark` to the splash URL from
 * settings.json (mirroring the lang param), and main.tsx syncs the html
 * theme class to it so `dark:` variants resolve correctly. `light` is the
 * fallback when the param is absent (first run / unset).
 *
 * Preset: same pattern — `&preset={preset}` is appended when the saved
 * theme preset is non-default; a missing/unknown param means bilibili.
 */
export function SplashScreen() {
  const [needsLanguage, setNeedsLanguage] = useState(
    () => new URLSearchParams(window.location.search).get('setup') === '1',
  )
  // The theme/preset params never change during the splash lifetime, so a
  // plain per-render read is enough (matches the showFfmpegBar derivation
  // below).
  const params = new URLSearchParams(window.location.search)
  const isDark = params.get('theme') === 'dark'
  // Why: the preset param comes from the URL, so the whitelist check uses
  // Object.hasOwn — a plain `in`/truthiness lookup would also match
  // prototype keys ('constructor', 'toString') and then crash on the
  // SPLASH_DOM_COLORS lookup (src/features/splash/lib/constants.ts);
  // anything unknown falls back to bilibili.
  const rawPreset = params.get('preset')
  const preset: SplashPreset =
    rawPreset !== null && Object.hasOwn(SPLASH_DOM_COLORS, rawPreset)
      ? (rawPreset as SplashPreset)
      : 'bilibili'
  const domColors = splashDomColor(isDark, preset)
  const { phase, onFadeComplete } = useSplashLifecycle(!needsLanguage)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [stepLabel, setStepLabel] = useState<string>('')
  const [ffmpegProgress, setFfmpegProgress] = useState<number | null>(null)
  const { t } = useTranslation()

  useThreeScene(canvasRef, phase !== 'done', isDark, preset)

  // Show the splash window once React has mounted. The window is created
  // hidden (visible(false)) to avoid a black frame during webview load; this
  // reveals it after first paint.
  useEffect(() => {
    invoke('show_splash').catch(() => {})
  }, [])

  // init_step: latest backend step label. progress: ffmpeg download %.
  useEffect(() => {
    const unlistenStep = listen<{ labelKey: string }>('init_step', (event) => {
      setStepLabel(event.payload.labelKey)
    })
    const unlistenProgress = listen<{ downloadId: string; percentage: number }>(
      'progress',
      (event) => {
        if (event.payload.downloadId === 'ffmpeg-install') {
          setFfmpegProgress(event.payload.percentage)
        }
      },
    )
    return () => {
      unlistenStep.then((fn) => fn())
      unlistenProgress.then((fn) => fn())
    }
  }, [])

  if (phase === 'done') return null

  if (needsLanguage) {
    return <SetupLanguage onComplete={() => setNeedsLanguage(false)} />
  }

  // Three.js particle animation + title + bottom label and, only while
  // ffmpeg is installing, a determinate progress bar.
  const showFfmpegBar =
    stepLabel === 'init.installing_ffmpeg' && ffmpegProgress !== null

  return (
    <div
      data-testid="splash-screen"
      data-tauri-drag-region
      className={cn(
        'fixed inset-0 z-50',
        'transition-opacity ease-out',
        phase === 'fading' ? 'opacity-0' : 'opacity-100',
      )}
      style={{ transitionDuration: `${FADE_DURATION_MS}ms` }}
      onTransitionEnd={function handleTransitionEnd(e) {
        if (e.target === e.currentTarget && e.propertyName === 'opacity') {
          onFadeComplete()
        }
      }}
    >
      {/* Inner container: rounded background + overflow-hidden clips the
          Three.js canvas to the rounded corners. The outer wrapper stays
          transparent so the macOS native window shadow follows the rounded
          shape (Windows opts out, see `create_splash_window`). */}
      <div
        className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-2xl"
        style={{ backgroundColor: splashBackgroundCss(isDark, preset) }}
      >
        <canvas
          ref={canvasRef}
          data-tauri-drag-region
          className="absolute inset-0 h-full w-full"
        />
        {/* Why: text-2xl is sized for the 360×360 splash window defined in
            src-tauri/src/window.rs; retune if the window dimensions change. */}
        <h1
          className={cn(
            'relative z-10 select-none',
            'font-sans text-2xl font-extralight tracking-[0.3em]',
            'fade-in animate-in duration-1000',
          )}
          style={{
            color: isDark ? '#e5e7ebee' : '#333333ee',
            textShadow: `0 0 40px rgba(${domColors.glowRgb},${isDark ? '0.35' : '0.2'})`,
          }}
        >
          <span style={{ color: domColors.hex }}>Bilibili</span> Downloader
        </h1>
        {showFfmpegBar && (
          <div className="absolute right-6 bottom-14 left-6 z-10 h-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div
              data-testid="splash-progress-fill"
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${ffmpegProgress}%`,
                backgroundColor: domColors.hex,
              }}
            />
          </div>
        )}
        {stepLabel && (
          <p className="absolute right-6 bottom-6 left-6 z-10 truncate text-center text-sm font-medium text-[#6B7280] select-none dark:text-[#9ca3af]">
            {t(stepLabel)}
          </p>
        )}
      </div>
    </div>
  )
}
