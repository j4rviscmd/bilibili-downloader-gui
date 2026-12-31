import { store } from '@/app/store'
import { buildEnqueuePart } from '@/features/video/lib/buildEnqueuePart'
import { partInputFor } from '@/features/video/lib/partInput'
import { shouldSelectPart } from '@/features/video/lib/partSelection'
import { defaultSubtitleConfigFor } from '@/features/video/model/inputSlice'
import type { PartResolver, ResolvedPart } from '@/shared/queue'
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
  // List pages without batch controls (#1064) mirror a plain search-page
  // download — auto qualities and the settings' default subtitle mode — while
  // playlist targets carry their batch settings on the target (#1065).
  const { defaultSubtitleMode, defaultSubtitleHardLans, defaultDanmaku } =
    store.getState().settings
  const settings = target.settings
  const resolvePart = (
    part: (typeof video.parts)[number],
    index: number,
    page: number,
  ): ResolvedPart => {
    const spec = buildEnqueuePart(
      partInputFor(video, part, {
        pending: { bvid: target.videoId, cid: target.cid, page },
        defaultSubtitle: defaultSubtitleConfigFor(
          defaultSubtitleMode,
          defaultSubtitleHardLans,
        ),
        defaultDanmaku: defaultDanmaku ?? false,
      }),
      index + 1,
      {
        videoId: target.videoId,
        ownerName: video.ownerName,
        epId: part.epId ?? null,
        batch: {
          videoQuality: settings?.videoQuality ?? null,
          audioQuality: settings?.audioQuality ?? null,
          subtitle: settings?.subtitle ?? null,
          danmaku: settings?.danmaku ?? null,
        },
        outputDir: settings?.outputDir ?? null,
      },
    )
    return {
      cid: part.cid,
      title: spec.title,
      thumbnailUrl: spec.thumbnailUrl,
      payload: {
        ...spec.payload,
        outputSubdir: settings?.outputSubdir ?? null,
      },
    }
  }

  const targetPage = target.page
  // Why: page=null is the playlist whole-video placeholder — its part list
  // was never fetched at enqueue time, so the runner resolves here once and
  // expands to every part (issue #1065).
  if (targetPage === null) {
    return {
      parts: video.parts.map((part, i) => resolvePart(part, i, part.page)),
    }
  }
  const index = video.parts.findIndex((part) =>
    shouldSelectPart(part, {
      contentType: video.contentType,
      videoEpId: video.epId,
      pending: { bvid: target.videoId, cid: target.cid, page: targetPage },
    }),
  )
  const part = video.parts[index]
  if (!part) throw new Error('ERR::PART_NOT_FOUND')
  return resolvePart(part, index, targetPage)
}
