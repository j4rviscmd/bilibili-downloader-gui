import { callPatchSettings } from '@/features/settings/api/settingApi'
import { pageDefForPath, pageKey } from '@/shared/layout/pages'
import { logger } from '@/shared/lib/logger'
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

export function useRecordLastOpenedPage(): void {
  const { pathname } = useLocation()
  // Ref (one hook instance in App) so navigation saves queue instead of
  // racing: patch_settings lock waiters poll rather than queue FIFO, so
  // overlapping saves could commit out of order and leave a stale page
  // behind. null keeps the first save synchronous
  const pendingSave = useRef<Promise<void> | null>(null)

  useEffect(() => {
    // Why: record on every navigation rather than at exit — Cmd+Q (macOS)
    // and programmatic exit bypass CloseRequested (CAUTION in
    // src-tauri/src/window.rs), so an exit-time save would miss those
    // exits (issue #1037)
    const def = pageDefForPath(pathname)
    // Why: /settings is never recorded — quitting while tweaking settings
    // should reopen the previous page, not the Settings page itself
    // (issue #1037)
    if (!def || pageKey(def) === '/settings') return
    // Why: the def's entry path (pageKey) is recorded, not the raw
    // pathname — /video-search (the results view) shares the /popular
    // def, so its keyword is not resumed on the next launch (issue #1037)
    const save =
      pendingSave.current?.then(() =>
        callPatchSettings({ lastOpenedPage: pageKey(def) }),
      ) ?? callPatchSettings({ lastOpenedPage: pageKey(def) })
    pendingSave.current = save.catch((e: unknown) => {
      logger.warn(`useRecordLastOpenedPage: save failed: ${String(e)}`)
    })
  }, [pathname])
}
