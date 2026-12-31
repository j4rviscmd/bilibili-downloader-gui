import { logger } from '@/shared/lib/logger'
import type { EnqueuePartSpec } from '@/shared/queue'
import { stageExpectations } from '../model/downloadProgress'
import type { Input, PartInput } from '../types'
import { matchesSelectedLan, selectedLanPriority } from './batchSettings'
import { TITLE_MAX_LENGTH } from './formSchema'

export type EnqueuePartContext = {
  videoId: string
  ownerName?: string | null
  epId: number | null
  batch: Input['batchSettings']
  outputDir: string | null
}

export function buildEnqueuePart(
  pi: PartInput,
  partIndex: number,
  { videoId, ownerName, epId, batch, outputDir }: EnqueuePartContext,
): EnqueuePartSpec {
  // Force-trim long filenames (tail cut): batch all-parts download
  // enqueues parts the user never opened, whose backend-provided
  // defaults can exceed the cap (schema2 only warns). The trailing
  // strip keeps the cut Windows-safe and drops a lone high surrogate
  // left by slicing an astral char mid-pair (serde_json rejects it at
  // the invoke boundary). The P{page} fallback keeps the title
  // non-empty when the strip eats all 100 chars (schema min(2)
  // validated the raw title only).
  const title =
    pi.title
      .trim()
      .slice(0, TITLE_MAX_LENGTH)
      .replace(/[\uD800-\uDBFF.\s]+$/, '') || `P${pi.page}`
  // Resolution order per field: an EXPLICIT per-part choice (user
  // changed it in the part's panel) beats the batch target, which
  // beats the part's own default (auto-seeded ladder top / off).
  const effVideoQuality =
    pi.videoQualityExplicit || !batch.videoQuality
      ? pi.videoQuality
      : batch.videoQuality
  const effAudioQuality =
    pi.audioQualityExplicit || !batch.audioQuality
      ? pi.audioQuality
      : batch.audioQuality
  const effSubtitle =
    pi.subtitleExplicit || !batch.subtitle ? pi.subtitle : batch.subtitle
  const effDanmaku =
    pi.danmakuExplicit || batch.danmaku == null ? pi.danmaku : batch.danmaku
  const subtitles = pi.subtitles ?? []
  // Match by exact or ai-stripped code, then sort by the
  // user's priority order (selectedLans index) with manual
  // subtitles before AI ones for the same language. Hard-sub
  // burns only the FIRST entry (backend .next()).
  const matched = subtitles
    .filter((s) => matchesSelectedLan(effSubtitle.selectedLans, s.lan))
    .sort((a, b) => {
      const pri =
        selectedLanPriority(effSubtitle.selectedLans, a.lan) -
        selectedLanPriority(effSubtitle.selectedLans, b.lan)
      if (pri !== 0) return pri
      return Number(a.isAi) - Number(b.isAi)
    })
  // Silent no-op guard: subtitles exist and a mode is set but
  // nothing matched — the selection and the fetched codes are
  // drifting apart (this is how the zh-CN/ai-zh bug hid).
  if (
    pi.subtitle.mode !== 'off' &&
    matched.length === 0 &&
    subtitles.length > 0
  ) {
    logger.warn(
      `subtitle selection matched nothing: fetched=[${subtitles.map((s) => s.lan).join(',')}] selected=[${pi.subtitle.selectedLans.join(',')}]`,
    )
  }
  // Unfetched part (panel never opened): pass the SELECTED
  // language codes through with empty tracks — the backend
  // fetches the part's subtitles itself and matches, so a
  // batch soft-sub selection still lands without a frontend
  // pre-fetch. Dropping the lans here would silently disable
  // subtitles (empty selected_lans → MergeMode::None).
  let selectedLans: string[]
  if (matched.length > 0) {
    selectedLans = matched.map((s) => s.lan)
  } else if (effSubtitle.mode !== 'off') {
    selectedLans = effSubtitle.selectedLans
  } else {
    selectedLans = []
  }
  const thumbnailUrl = pi.thumbnailUrl ?? null
  return {
    partIndex,
    cid: pi.cid,
    title,
    thumbnailUrl,
    // Snapshot the stage divisor now (issue #446): reading the lazy
    // quality shape later would break the progress denominator of a
    // background download whose part inputs no longer exist.
    expectedStages: stageExpectations(pi),
    payload: {
      videoId,
      cid: pi.cid,
      filename: title,
      quality: effVideoQuality ? parseInt(effVideoQuality, 10) : null,
      audioQuality: effAudioQuality ? parseInt(effAudioQuality, 10) : null,
      durationSeconds: pi.duration,
      thumbnailUrl,
      rawTitle: pi.rawTitle,
      ownerName: ownerName ?? null,
      page: pi.page,
      epId,
      // Batch-settings temporary override; null keeps settings.
      outputDir,
      subtitle: { mode: effSubtitle.mode, selectedLans, subtitles: matched },
      danmaku: effDanmaku,
    },
  }
}
