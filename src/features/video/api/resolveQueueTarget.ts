import { store } from '@/app/store'
import { buildEnqueuePart } from '@/features/video/lib/buildEnqueuePart'
import { partInputFor } from '@/features/video/lib/partInput'
import { shouldSelectPart } from '@/features/video/lib/partSelection'
import { defaultSubtitleConfigFor } from '@/features/video/model/inputSlice'
import type { PartResolver } from '@/shared/queue'
import { videoApi } from './videoApi'

export const resolveQueueTarget: PartResolver = async (target) => {
  const video = await store
    .dispatch(
      videoApi.endpoints.fetchVideoInfo.initiate(target.videoId, {
        subscribe: false,
      }),
    )
    .unwrap()
  // Why: reuse the search page's part-selection rule; watch-history targets
  // pin the exact part by cid while favorites/history only know page
  // (src/features/video/lib/partSelection.ts, issue #1055).
  const pending = { bvid: target.videoId, cid: target.cid, page: target.page }
  const index = video.parts.findIndex((part, i) =>
    shouldSelectPart(part, i, {
      contentType: video.contentType,
      videoEpId: video.epId,
      pending,
    }),
  )
  const part = video.parts[index]
  if (!part) throw new Error('ERR::PART_NOT_FOUND')
  // Why: list pages have no per-batch quality/subtitle controls, so mirror a
  // plain search-page download: auto qualities and the settings' default
  // subtitle mode (issue #1064).
  const { defaultSubtitleMode, defaultSubtitleHardLans } =
    store.getState().settings
  const spec = buildEnqueuePart(
    partInputFor(video, part, index, {
      pending,
      defaultSubtitle: defaultSubtitleConfigFor(
        defaultSubtitleMode,
        defaultSubtitleHardLans,
      ),
    }),
    index + 1,
    {
      videoId: target.videoId,
      ownerName: video.ownerName,
      epId: part.epId ?? null,
      batch: { videoQuality: null, audioQuality: null, subtitle: null },
      outputDir: null,
    },
  )
  return {
    cid: part.cid,
    title: spec.title,
    thumbnailUrl: spec.thumbnailUrl,
    payload: spec.payload,
  }
}
