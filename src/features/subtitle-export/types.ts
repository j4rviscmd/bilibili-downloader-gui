import type { SubtitleInfo } from '@/shared/queue'

export type SubtitleExportItemStatus = 'saving' | 'saved' | 'failed'

export type SubtitleExportResult = {
  status: SubtitleExportItemStatus
  path?: string
  error?: string
}

export type PartSubtitlesStatus = 'loading' | 'loaded' | 'error'

export type PartRow = {
  cid: number
  page: number
  part: string
  defaultTitle: string
  duration: number
  selected: boolean
  subtitles: SubtitleInfo[] | null
  subtitlesStatus: PartSubtitlesStatus
  subtitlesErrorKey: string | null
  selectedLans: string[]
}

export type SubtitleExportRequest = {
  outputDir: string
  subtitleUrl: string
  fileName: string
  maxDurationSecs: number | null
}
