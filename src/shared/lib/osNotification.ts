import { logger } from '@/shared/lib/logger'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification'

export async function notifyInBackground(
  enabled: boolean,
  title: string,
  body?: string,
): Promise<void> {
  if (!enabled) return
  try {
    if (await getCurrentWindow().isFocused()) return
    if (!(await isPermissionGranted())) {
      if ((await requestPermission()) !== 'granted') return
    }
    sendNotification({ title, body })
  } catch (e) {
    logger.error('OS notification failed', e)
  }
}
