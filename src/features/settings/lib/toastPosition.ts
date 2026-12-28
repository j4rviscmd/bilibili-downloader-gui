import type { ToastPosition } from 'react-toastify'

export const TOAST_POSITIONS = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
] as const satisfies readonly ToastPosition[]

export const DEFAULT_TOAST_POSITION: ToastPosition = 'bottom-right'

// Why: the backend stores the raw string unvalidated (same pattern as
// themePreset); an unknown or unset value must not make loading the whole
// settings fail, so parsing falls back to the default position.
export function parseToastPosition(value?: string): ToastPosition {
  return (
    TOAST_POSITIONS.find((position) => position === value) ??
    DEFAULT_TOAST_POSITION
  )
}
