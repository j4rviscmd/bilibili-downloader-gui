import { logger } from '@/shared/lib/logger'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { onAction } from '@tauri-apps/plugin-notification'
import { useEffect } from 'react'

export function useNotificationClickToFocus(): void {
  useEffect(() => {
    // Why: held for the whole app lifetime — on desktop, clicks are only
    // reported for notifications shown while an onAction listener existed
    // (@tauri-apps/plugin-notification onAction); 'tap' is the click on the
    // notification body, other actionIds are registered action buttons.
    // Note: on Windows a click is only reported while the toast is on
    // screen, not once it moves to the Action Center.
    const listener = onAction((event) => {
      if (event.actionId !== 'tap') return
      // Why: restore a minimized window first — show_main only calls
      // show() + set_focus() and focusing skips minimized windows on
      // Windows; unminimize is a harmless no-op otherwise.
      getCurrentWindow()
        .unminimize()
        .catch((e) => logger.error('unminimize failed', e))
        .finally(() => {
          // Why: show_main both re-shows a tray-hidden window and focuses
          // it (src-tauri/src/window.rs show_main); setFocus() alone cannot
          // reveal a hidden window.
          invoke('show_main').catch((e) => logger.error('show_main failed', e))
        })
    })
    void listener.catch((e) =>
      logger.error('notification onAction registration failed', e),
    )
    return () => {
      void listener.then((l) => l.unregister()).catch(() => {})
    }
  }, [])
}
