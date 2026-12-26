import { logger } from '@/shared/lib/logger'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { useEffect } from 'react'

const MENU_SELECT_ALL_EVENT = 'menu:select-all'

function isEditableElement(
  element: Element | null,
): element is HTMLInputElement | HTMLTextAreaElement | HTMLElement {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLElement && element.isContentEditable)
  )
}

function selectEditableText(
  element: HTMLInputElement | HTMLTextAreaElement | HTMLElement,
): void {
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
  ) {
    element.select()
    return
  }
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(element)
  selection.removeAllRanges()
  selection.addRange(range)
}

// Why: the macOS Edit menu's Select All item is custom (src-tauri/src/menu.rs)
// so Cmd+A is not consumed by AppKit's predefined selectAll: action. Editable
// fields still need native select-all, while elsewhere the chord is
// re-dispatched as a synthetic keydown to reuse the app's existing Cmd/Ctrl+A
// handlers (BatchSettingsBar, useListSelection).
export function useMenuSelectAll(): void {
  useEffect(() => {
    let disposed = false
    let unlisten: UnlistenFn | undefined
    listen(MENU_SELECT_ALL_EVENT, () => {
      if (disposed) return
      const active = document.activeElement
      if (isEditableElement(active)) {
        selectEditableText(active)
        return
      }
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'a',
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      )
    })
      .then((fn) => {
        if (disposed) fn()
        else unlisten = fn
      })
      .catch((e) =>
        logger.error(
          'useMenuSelectAll: failed to register menu:select-all listener',
          e,
        ),
      )
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])
}
