import { invoke } from '@tauri-apps/api/core'

import type { RemoveLogoOptions, RemoveLogoResult } from '../types'

export async function extractVideoFrame(
  inputPath: string,
  timeSec: number,
): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>('extract_video_frame', { inputPath, timeSec })
}

export async function probeVideoDuration(
  inputPath: string,
): Promise<number | null> {
  return invoke<number | null>('probe_video_duration', { inputPath })
}

export async function removeLogo(
  options: RemoveLogoOptions,
): Promise<RemoveLogoResult> {
  return invoke<RemoveLogoResult>('remove_logo', { options })
}
