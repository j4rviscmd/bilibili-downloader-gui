import type { CSSProperties } from 'react'
import { ToastContainer, type ToastPosition } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'

type Theme = 'light' | 'dark' | 'colored'

type ToasterProps = {
  theme?: 'light' | 'dark'
  /** Maps to react-toastify's `theme="colored"` (type-colored backgrounds). */
  richColors?: boolean
  position?: ToastPosition
}

/**
 * App-wide toast container backed by react-toastify.
 *
 * Replaces the previous sonner `<Toaster>`. `richColors` maps to
 * react-toastify's `theme="colored"` (type-colored backgrounds, matching
 * sonner's richColors). The Redux `theme` ('light' | 'dark') is applied
 * when `richColors` is off.
 *
 * CONSTRAINT: position defaults to bottom-right (the previous sonner
 * default); callers pass the user's `toastPosition` setting. The progress
 * bar is shown for remaining-time feedback.
 * The close button (x) is disabled app-wide — the Copy button lives
 * inside each toast body (top-right, see `@/shared/ui/toast`), and
 * toasts are dismissed via drag/swipe-to-dismiss.
 *
 * @why: --toastify-toast-width: fit-content lets short messages render
 *   on a single line (sonner-like) instead of wrapping at 320px; the
 *   max-w-[34rem] on toastClassName caps long errors from stretching
 *   too wide. The cap is rem-based so the number of characters per line
 *   stays the same across fontSize settings (a fixed px cap wrapped more
 *   messages the larger the setting).
 *
 * @why: --toastify-toast-padding (rem) and --toastify-toast-min-height
 *   (auto) override react-toastify's defaults (14px / 64px) so the toast
 *   hugs its content instead of leaving a large fixed margin around
 *   single-line messages. The padding is rem-based to scale with the
 *   user's fontSize setting (applied on <html>), keeping the toast
 *   visually consistent across font sizes; min-height: auto drops the
 *   64px floor so the content height alone decides the toast height.
 *
 * @why: Radix Dialog (modal) sets pointer-events: none on body siblings
 *   while open, which would disable react-toastify's portal. Force auto
 *   so drag/swipe-to-dismiss and the Copy button stay clickable above
 *   open dialogs (e.g. logout confirmation). zIndex keeps toasts above
 *   dialogs (z-50) and other overlays.
 *
 * NOTE: `select-none` is applied via `toastClassName` so toast text is
 *   uniformly non-selectable — the per-toast Copy button covers the copy
 *   use case (see `@/shared/ui/toast`).
 */
const Toaster = ({ theme, richColors, position }: ToasterProps) => {
  const resolvedTheme: Theme = richColors ? 'colored' : (theme ?? 'light')
  return (
    <ToastContainer
      position={position ?? 'bottom-right'}
      theme={resolvedTheme}
      closeButton={false}
      newestOnTop={false}
      closeOnClick={false}
      // Why: react-toastify pauses auto-dismiss while the window is
      // unfocused (default true); backgrounded sessions accumulated
      // frozen toasts stacked over the bottom-right download dock.
      // sonner (the previous toaster) never paused on focus loss.
      pauseOnFocusLoss={false}
      pauseOnHover
      draggable
      toastClassName="select-none max-w-[34rem]"
      style={
        {
          '--toastify-toast-width': 'fit-content',
          // Why: react-toastify's stylesheet declares
          // --toastify-font-family: sans-serif and applies it on
          // .Toastify__toast, so toasts would render in bare sans-serif
          // instead of the app's inherited font. Re-point the variable
          // at the app font so toasts follow the picked font and the
          // per-language stacks (html:lang(...) overrides in
          // src/styles/index.css).
          '--toastify-font-family': 'var(--app-font-pick, var(--app-font))',
          '--toastify-toast-padding': '0.5rem',
          '--toastify-toast-min-height': 'auto',
          zIndex: 9999,
          pointerEvents: 'auto',
        } as CSSProperties
      }
    />
  )
}

export { Toaster }
