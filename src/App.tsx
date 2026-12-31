import { useSelector } from '@/app/store'
import { MenuAboutDialog } from '@/features/about'
import { FirefoxPermissionDialog } from '@/features/login'
import {
  useDownloadCompletionNotifications,
  useNotificationClickToFocus,
  useTaskbarProgress,
} from '@/features/notifications'
import { useFontFamilyEffect } from '@/features/settings/hooks/useFontFamilyEffect'
import { useFontSizeEffect } from '@/features/settings/hooks/useFontSizeEffect'
import { useFontSizeShortcuts } from '@/features/settings/hooks/useFontSizeShortcuts'
import { useRecordLastOpenedPage } from '@/features/settings/hooks/useRecordLastOpenedPage'
import { useThemeEffect } from '@/features/settings/hooks/useThemeEffect'
import { parseToastPosition } from '@/features/settings/lib/toastPosition'
import { UpdateNotification } from '@/features/updater'
import IndexPage from '@/pages'
import ErrorPage from '@/pages/error'
import InitPage from '@/pages/init'
import { useMenuSelectAll } from '@/shared/hooks/useMenuSelectAll'
import { useRevealMainWindow } from '@/shared/hooks/useRevealMainWindow'
import { PersistentPageLayout } from '@/shared/layout/PersistentPageLayout'
import { Toaster } from '@/shared/ui/toaster'
import '@/styles/global.css'
import { useEffect } from 'react'
import { Route, Routes } from 'react-router'

function App() {
  const theme = useSelector((state) => state.settings.theme) ?? 'light'
  const toastPosition = parseToastPosition(
    useSelector((state) => state.settings.toastPosition),
  )
  useThemeEffect()
  useFontSizeEffect()
  useFontFamilyEffect()
  useFontSizeShortcuts()
  useMenuSelectAll()
  useRecordLastOpenedPage()
  useTaskbarProgress()
  useDownloadCompletionNotifications()
  useNotificationClickToFocus()
  useRevealMainWindow()

  useEffect(() => {
    if (import.meta.env.DEV) return

    const handleContextMenu = (e: Event) => e.preventDefault()
    document.addEventListener('contextmenu', handleContextMenu, {
      capture: true,
    })
    return () => document.removeEventListener('contextmenu', handleContextMenu)
  }, [])

  return (
    <>
      <Routes>
        <Route path="/" element={<IndexPage />} />
        <Route path="/init" element={<InitPage />} />
        <Route path="/error" element={<ErrorPage />} />
        <Route path="/*" element={<PersistentPageLayout />} />
      </Routes>
      <MenuAboutDialog />
      <FirefoxPermissionDialog />
      <UpdateNotification />
      <Toaster richColors theme={theme} position={toastPosition} />
    </>
  )
}

export default App
