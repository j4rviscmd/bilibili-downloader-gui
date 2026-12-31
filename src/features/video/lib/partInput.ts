import type {
  PartInput,
  PendingDownload,
  SubtitleConfig,
  Video,
  VideoPart,
} from '../types'
import { shouldSelectPart } from './partSelection'

export function partInputFor(
  video: Video,
  part: VideoPart,
  ctx: {
    pending: PendingDownload | null
    defaultSubtitle: SubtitleConfig
    defaultDanmaku: boolean
  },
): PartInput {
  return {
    cid: part.cid,
    page: part.page,
    // Why: the previous inline `v.title === p.part` check compared the
    // sanitized title against the raw part name, so title-replacement rules
    // (issue #233) broke the match and filenames came out as "Title Title".
    // The backend now owns the assembly (build_default_part_title in
    // src-tauri/src/utils/sanitize.rs) — FE stays presentation-only.
    // Filename precomputed by the backend (dedup vs video title included)
    title: part.defaultTitle,
    videoQuality: '',
    audioQuality: '',
    selected: shouldSelectPart(part, {
      contentType: video.contentType,
      videoEpId: video.epId,
      pending: ctx.pending,
    }),
    duration: part.duration,
    subtitle: ctx.defaultSubtitle,
    danmaku: ctx.defaultDanmaku,
    thumbnailUrl: part.thumbnail.url,
    rawTitle: part.rawTitle,
    qualitiesLoading: false,
  }
}
