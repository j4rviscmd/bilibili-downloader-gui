export type LogoRect = { x: number; y: number; w: number; h: number }

export type VideoSize = { width: number; height: number }

export type RemoveLogoOptions = {
  inputPath: string
  outputPath: string
  rects: LogoRect[]
}

export type RemoveLogoResult = { outputPath: string }

export type DelogoProgress = {
  progress: number
  currentTimeSec: number
  totalDurationSec: number
}

export type DelogoStatus = 'idle' | 'removing' | 'success' | 'error'
