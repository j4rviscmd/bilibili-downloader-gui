import { toast } from '@/shared/ui/toast'
import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { open, save } from '@tauri-apps/plugin-dialog'
import { error as logError } from '@tauri-apps/plugin-log'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  extractVideoFrame,
  probeVideoDuration,
  removeLogo,
} from '../api/delogoApi'
import {
  commitHistory,
  emptyHistory,
  redoHistory,
  undoHistory,
  type History,
} from '../lib/history'
import type {
  DelogoProgress,
  DelogoStatus,
  LogoRect,
  VideoSize,
} from '../types'

export type FrameState = { url: string; size: VideoSize; timeSec: number }

type RectsState = { rects: LogoRect[]; selected: number }

export type UseDelogoResult = {
  inputPath: string | null
  outputPath: string | null
  status: DelogoStatus
  progress: DelogoProgress | null
  elapsedSec: number
  remainingSec: number | null
  frame: FrameState | null
  frameError: string | null
  durationSec: number | null
  seekTime: number
  seekMax: number
  rects: LogoRect[]
  selected: number
  canUndo: boolean
  canRedo: boolean
  handleBrowse: () => Promise<void>
  handleChooseOutput: () => Promise<void>
  handleSeek: (timeSec: number) => void
  handleFrameLoad: (size: VideoSize) => void
  handleReveal: () => Promise<void>
  handleRemove: () => Promise<void>
  reset: () => void
  addRect: (rect: LogoRect) => void
  updateRect: (index: number, rect: LogoRect, commit?: boolean) => void
  selectRect: (index: number) => void
  deleteRect: (index: number) => void
  undo: () => void
  redo: () => void
}

const INITIAL_SEEK_SEC = 1
const SEEK_END_MARGIN_SEC = 0.1
const EMPTY_RECTS: RectsState = { rects: [], selected: -1 }

const DELOGO_ERROR_MAP: Record<string, string> = {
  'ERR::DELOGO_INPUT_NOT_FOUND': 'delogo.error.input_not_found',
  'ERR::DELOGO_UNSUPPORTED_FORMAT': 'delogo.error.unsupported_format',
  'ERR::DELOGO_UNSUPPORTED_OUTPUT_FORMAT':
    'delogo.error.unsupported_output_format',
  'ERR::DELOGO_SAME_PATH': 'delogo.error.same_path',
  'ERR::DELOGO_NO_RECT': 'delogo.error.no_rect',
  'ERR::DELOGO_INVALID_RECT': 'delogo.error.invalid_rect',
  'ERR::DELOGO_BUSY': 'delogo.error.busy',
  'ERR::DELOGO_FRAME_EXTRACT_FAILED': 'delogo.error.frame_extract_failed',
  'ERR::DELOGO_FFMPEG_FAILED': 'delogo.error.ffmpeg_failed',
}

function mapDelogoError(raw: string, t: (key: string) => string): string {
  // Why: backend errors append detail lines (exit code, stderr) after the
  // ERR:: code, so match by substring instead of equality.
  for (const [code, key] of Object.entries(DELOGO_ERROR_MAP)) {
    if (raw.includes(code)) return t(key)
  }
  return raw
}

function makeDefaultOutputName(inputPath: string): string {
  const filename = inputPath.split(/[\\/]/).pop() ?? 'output.mp4'
  const dot = filename.lastIndexOf('.')
  if (dot <= 0) return `${filename}_delogo.mp4`
  return `${filename.slice(0, dot)}_delogo.mp4`
}

export function useDelogo(): UseDelogoResult {
  const { t } = useTranslation()
  const [inputPath, setInputPath] = useState<string | null>(null)
  const [outputPath, setOutputPath] = useState<string | null>(null)
  const [status, setStatus] = useState<DelogoStatus>('idle')
  const [progress, setProgress] = useState<DelogoProgress | null>(null)
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null)
  const [finalElapsedSec, setFinalElapsedSec] = useState<number | null>(null)
  const [frame, setFrame] = useState<FrameState | null>(null)
  const [frameError, setFrameError] = useState<string | null>(null)
  const [durationSec, setDurationSec] = useState<number | null>(null)
  const [seekTime, setSeekTime] = useState(0)
  const [history, setHistory] = useState<History<RectsState>>(() =>
    emptyHistory(EMPTY_RECTS),
  )

  const frameRef = useRef<FrameState | null>(null)
  const inputPathRef = useRef<string | null>(null)
  const pendingSeekRef = useRef<number | null>(null)
  const fetchingRef = useRef(false)
  const removingRef = useRef(false)

  useEffect(() => {
    let unlisten: UnlistenFn | undefined
    void listen<DelogoProgress>('delogo://progress', (event) => {
      setProgress(event.payload)
    }).then((fn) => {
      unlisten = fn
    })
    return () => {
      unlisten?.()
    }
  }, [])

  useEffect(
    () => () => {
      inputPathRef.current = null
      pendingSeekRef.current = null
      if (frameRef.current) URL.revokeObjectURL(frameRef.current.url)
    },
    [],
  )

  const clearFrame = useCallback(() => {
    if (frameRef.current) URL.revokeObjectURL(frameRef.current.url)
    frameRef.current = null
    setFrame(null)
    setFrameError(null)
  }, [])

  const pump = useCallback(
    function pumpFrames() {
      const path = inputPathRef.current
      if (!path || fetchingRef.current) return
      const timeSec = pendingSeekRef.current
      if (timeSec === null) return
      pendingSeekRef.current = null
      fetchingRef.current = true
      extractVideoFrame(path, timeSec)
        .then((buffer) => {
          if (inputPathRef.current !== path) return
          const url = URL.createObjectURL(
            new Blob([buffer], { type: 'image/jpeg' }),
          )
          if (frameRef.current) URL.revokeObjectURL(frameRef.current.url)
          const next: FrameState = {
            url,
            size: frameRef.current?.size ?? { width: 0, height: 0 },
            timeSec,
          }
          frameRef.current = next
          setFrame(next)
          setFrameError(null)
        })
        .catch((e: unknown) => {
          if (inputPathRef.current !== path) return
          const raw = e instanceof Error ? e.message : String(e)
          const description = mapDelogoError(raw, t)
          setFrameError(description)
          toast.error(t('delogo.frameFailed'), { description })
        })
        .finally(() => {
          fetchingRef.current = false
          pumpFrames()
        })
    },
    [t],
  )

  const seekTo = useCallback(
    (timeSec: number, duration: number | null) => {
      const limit =
        duration === null
          ? timeSec
          : Math.max(0, duration - SEEK_END_MARGIN_SEC)
      const clamped = Math.min(timeSec, limit)
      setSeekTime(clamped)
      pendingSeekRef.current = clamped
      pump()
    },
    [pump],
  )

  const loadInput = useCallback(
    (path: string | null) => {
      clearFrame()
      pendingSeekRef.current = null
      inputPathRef.current = path
      setInputPath(path)
      setOutputPath(null)
      setStatus('idle')
      setProgress(null)
      setStartedAtMs(null)
      setFinalElapsedSec(null)
      setDurationSec(null)
      setHistory(emptyHistory(EMPTY_RECTS))
    },
    [clearFrame],
  )

  const handleBrowse = useCallback(async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
    })
    if (typeof selected !== 'string') return
    loadInput(selected)
    const duration = await probeVideoDuration(selected)
    if (inputPathRef.current !== selected) return
    setDurationSec(duration)
    seekTo(
      duration === null
        ? INITIAL_SEEK_SEC
        : Math.min(INITIAL_SEEK_SEC, duration / 2),
      duration,
    )
  }, [loadInput, seekTo])

  const handleChooseOutput = useCallback(async () => {
    if (!inputPath) return
    const selected = await save({
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
      defaultPath: makeDefaultOutputName(inputPath),
    })
    if (typeof selected === 'string') {
      setOutputPath(selected)
      setStatus('idle')
    }
  }, [inputPath])

  const handleSeek = useCallback(
    (timeSec: number) => {
      seekTo(timeSec, durationSec)
    },
    [seekTo, durationSec],
  )

  const handleFrameLoad = useCallback((size: VideoSize) => {
    if (frameRef.current) frameRef.current = { ...frameRef.current, size }
    setFrame((prev) => (prev ? { ...prev, size } : prev))
  }, [])

  const handleReveal = useCallback(async () => {
    if (!outputPath) return
    await invoke('reveal_in_folder', { path: outputPath }).catch((e) => {
      logError(`Failed to reveal in folder: ${e}`)
    })
  }, [outputPath])

  const commitRects = useCallback(
    (update: (present: RectsState) => RectsState, commit = true) => {
      if (removingRef.current) return
      setHistory((h) => {
        const present = update(h.present)
        return commit ? commitHistory(h, present) : { ...h, present }
      })
      setStatus((s) => (s === 'success' ? 'idle' : s))
    },
    [],
  )

  const addRect = useCallback(
    (rect: LogoRect) => {
      commitRects((p) => ({
        rects: [...p.rects, rect],
        selected: p.rects.length,
      }))
    },
    [commitRects],
  )

  const updateRect = useCallback(
    (index: number, rect: LogoRect, commit = true) => {
      commitRects(
        (p) => ({
          ...p,
          rects: p.rects.map((r, i) => (i === index ? rect : r)),
        }),
        commit,
      )
    },
    [commitRects],
  )

  const selectRect = useCallback((index: number) => {
    setHistory((h) =>
      h.present.selected === index
        ? h
        : { ...h, present: { ...h.present, selected: index } },
    )
  }, [])

  const deleteRect = useCallback(
    (index: number) => {
      commitRects((p) => {
        const rects = p.rects.filter((_, i) => i !== index)
        return {
          rects,
          selected: rects.length === 0 ? -1 : Math.min(index, rects.length - 1),
        }
      })
    },
    [commitRects],
  )

  const undo = useCallback(() => {
    if (removingRef.current) return
    setHistory((h) => undoHistory(h))
    setStatus((s) => (s === 'success' ? 'idle' : s))
  }, [])

  const redo = useCallback(() => {
    if (removingRef.current) return
    setHistory((h) => redoHistory(h))
    setStatus((s) => (s === 'success' ? 'idle' : s))
  }, [])

  const handleRemove = useCallback(async () => {
    if (
      removingRef.current ||
      !inputPath ||
      !outputPath ||
      history.present.rects.length === 0
    ) {
      return
    }
    removingRef.current = true

    setProgress(null)
    setFinalElapsedSec(null)
    const startedAt = Date.now()
    setStartedAtMs(startedAt)
    setStatus('removing')
    try {
      await removeLogo({
        inputPath,
        outputPath,
        rects: history.present.rects,
      })
      setStatus('success')
      setFinalElapsedSec((Date.now() - startedAt) / 1000)
      setProgress((prev) => ({
        progress: 100,
        currentTimeSec: prev?.currentTimeSec ?? 0,
        totalDurationSec: prev?.totalDurationSec ?? 0,
      }))
      toast.success(t('delogo.success'), {
        action: {
          label: t('delogo.openFolder'),
          onClick: () => {
            void handleReveal()
          },
        },
      })
    } catch (e) {
      setStatus('error')
      setProgress(null)
      setFinalElapsedSec(null)
      const raw = e instanceof Error ? e.message : String(e)
      toast.error(t('delogo.failed'), {
        description: mapDelogoError(raw, t),
      })
    } finally {
      removingRef.current = false
      setStartedAtMs(null)
    }
  }, [inputPath, outputPath, history.present.rects, t, handleReveal])

  const reset = useCallback(() => {
    loadInput(null)
    setSeekTime(0)
  }, [loadInput])

  const { rects, selected } = history.present
  const elapsedSec =
    startedAtMs !== null
      ? Math.max(0, (Date.now() - startedAtMs) / 1000)
      : (finalElapsedSec ?? 0)
  const remainingSec =
    progress && progress.progress > 1
      ? (elapsedSec * (100 - progress.progress)) / progress.progress
      : null

  return {
    inputPath,
    outputPath,
    status,
    progress,
    elapsedSec,
    remainingSec,
    frame,
    frameError,
    durationSec,
    seekTime,
    seekMax:
      durationSec === null ? 0 : Math.max(0, durationSec - SEEK_END_MARGIN_SEC),
    rects,
    selected,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    handleBrowse,
    handleChooseOutput,
    handleSeek,
    handleFrameLoad,
    handleReveal,
    handleRemove,
    reset,
    addRect,
    updateRect,
    selectRect,
    deleteRect,
    undo,
    redo,
  }
}
