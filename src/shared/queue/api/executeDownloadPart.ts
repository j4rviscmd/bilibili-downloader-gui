import { logger } from '@/shared/lib/logger'
import { invoke } from '@tauri-apps/api/core'

import type { DownloadPartPayload } from '../types'

/** Default part executor: invokes the backend `download_video` command. */
export type PartExecutor = (
  payload: DownloadPartPayload,
  ids: { downloadId: string; parentId: string },
) => Promise<string>

/**
 * Executes one queued part via the Tauri backend.
 *
 * Successor of the abolished `features/video/api/downloadVideo.ts`: pure
 * invocation — no queue bookkeeping (the runner owns status transitions),
 * which makes it trivially replaceable by a fake in runner unit tests.
 *
 * @returns Resolves with the output file path; rejects with the raw error
 *   (classified by the runner).
 */
export const executeDownloadPart: PartExecutor = async (payload, ids) => {
  logger.info(
    `executeDownloadPart: starting id=${ids.downloadId}, videoId=${payload.videoId}, cid=${payload.cid}`,
  )
  // Observability: the subtitle payload decides whether the backend embeds
  // anything (empty selectedLans → MergeMode::None). This line pinpoints
  // which layer dropped the selection when subtitles go missing.
  logger.info(
    `executeDownloadPart: subtitle mode=${payload.subtitle?.mode}, lans=[${payload.subtitle?.selectedLans.join(',')}], subs=${payload.subtitle?.subtitles.length}`,
  )
  const outputPath = await invoke<string>('download_video', {
    options: {
      bvid: payload.videoId,
      cid: payload.cid,
      filename: payload.filename,
      quality: payload.quality,
      audioQuality: payload.audioQuality,
      downloadId: ids.downloadId,
      parentId: ids.parentId,
      durationSeconds: payload.durationSeconds,
      thumbnailUrl: payload.thumbnailUrl,
      rawTitle: payload.rawTitle ?? null,
      ownerName: payload.ownerName ?? null,
      page: payload.page,
      epId: payload.epId,
      subtitle: payload.subtitle,
      danmaku: payload.danmaku,
      // Batch-settings temporary override; null keeps the settings'
      // dl_output_path.
      outputDir: payload.outputDir ?? null,
      outputSubdir: payload.outputSubdir ?? null,
    },
  })
  logger.info(
    `executeDownloadPart: completed id=${ids.downloadId}, outputPath=${outputPath}`,
  )
  return outputPath
}
