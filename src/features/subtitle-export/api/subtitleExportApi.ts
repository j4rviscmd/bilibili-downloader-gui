import { invoke } from '@tauri-apps/api/core'

import type { SubtitleExportRequest } from '../types'

export async function exportSubtitle(
  req: SubtitleExportRequest,
): Promise<string> {
  return invoke<string>('export_subtitle', req)
}
