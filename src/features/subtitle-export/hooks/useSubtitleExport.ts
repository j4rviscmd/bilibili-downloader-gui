import { interceptInvokeError } from '@/app/lib/invokeErrorHandler'
import { store, useSelector } from '@/app/store'
import { openDirectoryDialog } from '@/features/settings/lib/directoryDialog'
import {
  createConcurrencyLimiter,
  expandShortUrl,
  extractContentId,
  fetchSubtitlesForPart,
  videoApi,
} from '@/features/video'
import { logger } from '@/shared/lib/logger'
import { mapBackendError } from '@/shared/lib/mapBackendError'
import type { SubtitleInfo } from '@/shared/queue'
import { toast } from '@/shared/ui/toast'
import { invoke } from '@tauri-apps/api/core'
import type { TFunction } from 'i18next'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { exportSubtitle } from '../api/subtitleExportApi'
import { buildSubtitleFileName } from '../lib/fileName'
import type { PartRow, SubtitleExportResult } from '../types'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'
export type SaveStatus = 'idle' | 'saving' | 'done'

export type UseSubtitleExportResult = {
  url: string
  setUrl: (url: string) => void
  loadStatus: LoadStatus
  loadError: string | null
  videoTitle: string | null
  parts: PartRow[]
  outputDir: string
  outputDirOverridden: boolean
  saveStatus: SaveStatus
  results: Record<string, SubtitleExportResult>
  savedCount: number
  failedCount: number
  summary: string | null
  canSave: boolean
  handleLoad: () => Promise<void>
  togglePart: (cid: number) => void
  toggleLan: (cid: number, lan: string) => void
  retrySubtitles: (cid: number) => Promise<void>
  handlePickOutputDir: () => Promise<void>
  handleResetOutputDir: () => void
  handleSave: () => Promise<void>
  handleReveal: () => Promise<void>
  reset: () => void
}

const SUBTITLE_LIST_CONCURRENCY = 4

const EXPORT_ERROR_MAP: Record<string, string> = {
  'ERR::SUBTITLE_EXPORT_OUTPUT_DIR_INVALID':
    'subtitleExport.error.outputDirInvalid',
  'ERR::SUBTITLE_EXPORT_INVALID_FILE_NAME':
    'subtitleExport.error.invalidFileName',
}

function mapExportError(raw: string, t: TFunction): string {
  for (const [code, key] of Object.entries(EXPORT_ERROR_MAP)) {
    if (raw.includes(code)) return t(key)
  }
  const sharedKey = mapBackendError(raw)
  return sharedKey ? t(sharedKey) : raw
}

function resultKey(cid: number, lan: string): string {
  return `${cid}:${lan}`
}

function isShortUrl(url: string): boolean {
  try {
    return /^b23\.tv$/i.test(new URL(url).hostname)
  } catch {
    return false
  }
}

function summaryKey(saved: number, failed: number): string {
  if (failed === 0) return 'subtitleExport.summary_saved'
  if (saved === 0) return 'subtitleExport.summary_failed'
  return 'subtitleExport.summary_mixed'
}

export function useSubtitleExport(): UseSubtitleExportResult {
  const { t } = useTranslation()
  const dlOutputPath = useSelector((state) => state.settings.dlOutputPath)
  const [url, setUrl] = useState('')
  const [loadStatus, setLoadStatus] = useState<LoadStatus>('idle')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [videoTitle, setVideoTitle] = useState<string | null>(null)
  const [parts, setParts] = useState<PartRow[]>([])
  const [outputDirOverride, setOutputDirOverride] = useState<string | null>(
    null,
  )
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [summary, setSummary] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, SubtitleExportResult>>(
    {},
  )
  const loadSeq = useRef(0)
  const bvidRef = useRef<string | null>(null)
  const outputDirRef = useRef<string | null>(null)

  const fetchPartSubtitles = useCallback(
    async (bvid: string, cid: number, seq: number) => {
      let subtitles: SubtitleInfo[] = []
      let errorKey: string | null = null
      try {
        subtitles = await fetchSubtitlesForPart(bvid, cid)
      } catch (e) {
        const message = await interceptInvokeError(store, e)
        if (message?.includes('ERR::SUBTITLE_LOGIN_REQUIRED')) {
          errorKey = 'video.subtitle_login_required'
        } else {
          logger.error(`Failed to fetch subtitles for cid=${cid}`, message ?? e)
          errorKey = 'subtitleExport.subtitlesLoadFailed'
        }
      }
      if (seq !== loadSeq.current) return
      setParts((prev) =>
        prev.map((row) =>
          row.cid === cid
            ? {
                ...row,
                subtitles,
                subtitlesStatus: errorKey ? 'error' : 'loaded',
                subtitlesErrorKey: errorKey,
                selected: subtitles.length > 0,
                selectedLans: subtitles.map((s) => s.lan),
              }
            : row,
        ),
      )
    },
    [],
  )

  const handleLoad = useCallback(async () => {
    const seq = ++loadSeq.current
    setLoadError(null)
    setLoadStatus('loading')
    setSaveStatus('idle')
    setSummary(null)
    setResults({})
    setVideoTitle(null)
    setParts([])
    try {
      let resolved = url.trim()
      if (isShortUrl(resolved)) {
        try {
          resolved = await expandShortUrl(resolved)
        } catch {
          if (seq === loadSeq.current) {
            setLoadError(t('validation.video.url.short_url_expand_failed'))
            setLoadStatus('error')
          }
          return
        }
      }
      const contentId = extractContentId(resolved)
      if (!contentId) {
        setLoadError(t('validation.video.url.subtitle_format'))
        setLoadStatus('error')
        return
      }
      const video = await store
        .dispatch(
          videoApi.endpoints.fetchContentInfo.initiate(contentId, {
            subscribe: false,
          }),
        )
        .unwrap()
      if (seq !== loadSeq.current) return
      bvidRef.current = video.bvid
      setVideoTitle(video.title)
      setParts(
        video.parts.map((part) => ({
          cid: part.cid,
          page: part.page,
          part: part.part,
          defaultTitle: part.defaultTitle,
          duration: part.duration,
          selected: true,
          subtitles: null,
          subtitlesStatus: 'loading',
          subtitlesErrorKey: null,
          selectedLans: [],
        })),
      )
      setLoadStatus('ready')
      const limiter = createConcurrencyLimiter(SUBTITLE_LIST_CONCURRENCY)
      await Promise.all(
        video.parts.map((part) =>
          limiter.run(() => fetchPartSubtitles(video.bvid, part.cid, seq)),
        ),
      )
    } catch (e) {
      if (seq !== loadSeq.current) return
      const message = await interceptInvokeError(store, e)
      if (seq !== loadSeq.current) return
      const key = message ? mapBackendError(message) : null
      logger.error('Failed to load the video for subtitle export', message ?? e)
      setLoadError(key ? t(key) : t('subtitleExport.loadFailed'))
      setLoadStatus('error')
    }
  }, [fetchPartSubtitles, t, url])

  const togglePart = useCallback((cid: number) => {
    setParts((prev) =>
      prev.map((row) => {
        if (row.cid !== cid) return row
        const lans = row.subtitles ?? []
        if (lans.length === 0) return row
        const selected = !row.selected
        return {
          ...row,
          selected,
          selectedLans: selected ? lans.map((s) => s.lan) : [],
        }
      }),
    )
  }, [])

  const toggleLan = useCallback((cid: number, lan: string) => {
    setParts((prev) =>
      prev.map((row) => {
        if (row.cid !== cid) return row
        const selectedLans = row.selectedLans.includes(lan)
          ? row.selectedLans.filter((l) => l !== lan)
          : [...row.selectedLans, lan]
        return { ...row, selectedLans, selected: selectedLans.length > 0 }
      }),
    )
  }, [])

  const retrySubtitles = useCallback(
    async (cid: number) => {
      const bvid = bvidRef.current
      if (!bvid) return
      setParts((prev) =>
        prev.map((row) =>
          row.cid === cid
            ? { ...row, subtitlesStatus: 'loading', subtitlesErrorKey: null }
            : row,
        ),
      )
      await fetchPartSubtitles(bvid, cid, loadSeq.current)
    },
    [fetchPartSubtitles],
  )

  const outputDir = outputDirOverride ?? dlOutputPath

  useEffect(() => {
    outputDirRef.current = outputDir
    setResults({})
    setSummary(null)
  }, [outputDir])

  const handlePickOutputDir = useCallback(async () => {
    const dir = await openDirectoryDialog('search.output_dir_picker', outputDir)
    if (dir) setOutputDirOverride(dir)
  }, [outputDir])

  const handleResetOutputDir = useCallback(() => {
    setOutputDirOverride(null)
  }, [])

  const handleSave = useCallback(async () => {
    const targets = parts.flatMap((row) => {
      if (!row.selected || !row.subtitles) return []
      return row.selectedLans.flatMap((lan) => {
        if (results[resultKey(row.cid, lan)]?.status === 'saved') return []
        const sub = row.subtitles?.find((s) => s.lan === lan)
        return sub ? [{ row, sub }] : []
      })
    })
    if (targets.length === 0) return
    const saveDir = outputDir
    setSaveStatus('saving')
    setResults((prev) => {
      const next = { ...prev }
      for (const { row, sub } of targets) {
        next[resultKey(row.cid, sub.lan)] = { status: 'saving' }
      }
      return next
    })
    const settled = await Promise.allSettled(
      targets.map(({ row, sub }) =>
        exportSubtitle({
          outputDir,
          subtitleUrl: sub.subtitleUrl,
          fileName: buildSubtitleFileName(row.defaultTitle, sub.lan),
          maxDurationSecs: row.duration,
        }),
      ),
    )
    setResults((prev) => {
      if (outputDirRef.current !== saveDir) return prev
      const next = { ...prev }
      settled.forEach((outcome, i) => {
        const { row, sub } = targets[i]
        const key = resultKey(row.cid, sub.lan)
        if (outcome.status === 'fulfilled') {
          next[key] = { status: 'saved', path: outcome.value }
        } else {
          const raw =
            outcome.reason instanceof Error
              ? outcome.reason.message
              : String(outcome.reason)
          next[key] = { status: 'failed', error: mapExportError(raw, t) }
        }
      })
      return next
    })
    const saved = settled.filter((o) => o.status === 'fulfilled').length
    const failed = settled.length - saved
    const text = t(summaryKey(saved, failed), {
      total: settled.length,
      saved,
      failed,
    })
    if (saved > 0) toast.success(text)
    else toast.error(text)
    if (outputDirRef.current === saveDir) setSummary(text)
    setSaveStatus('done')
  }, [parts, results, outputDir, t])

  const savedCount = Object.values(results).filter(
    (r) => r.status === 'saved',
  ).length
  const failedCount = Object.values(results).filter(
    (r) => r.status === 'failed',
  ).length
  const pendingCount = parts.reduce(
    (count, row) =>
      row.selected && row.subtitles
        ? count +
          row.selectedLans.filter(
            (lan) => results[resultKey(row.cid, lan)]?.status !== 'saved',
          ).length
        : count,
    0,
  )
  const partsLoading = parts.some((row) => row.subtitlesStatus === 'loading')
  const canSave = saveStatus !== 'saving' && pendingCount > 0 && !partsLoading

  const handleReveal = useCallback(async () => {
    await invoke('open_file', { path: outputDir }).catch((e) => {
      logger.error('Failed to open the output folder', e)
      toast.error(t('subtitleExport.error.openFolder'))
    })
  }, [outputDir, t])

  const reset = useCallback(() => {
    loadSeq.current++
    setUrl('')
    setLoadStatus('idle')
    setLoadError(null)
    setVideoTitle(null)
    setParts([])
    setOutputDirOverride(null)
    setSaveStatus('idle')
    setSummary(null)
    setResults({})
  }, [])

  return {
    url,
    setUrl,
    loadStatus,
    loadError,
    videoTitle,
    parts,
    outputDir,
    outputDirOverridden: outputDirOverride !== null,
    saveStatus,
    results,
    savedCount,
    failedCount,
    summary,
    canSave,
    handleLoad,
    togglePart,
    toggleLan,
    retrySubtitles,
    handlePickOutputDir,
    handleResetOutputDir,
    handleSave,
    handleReveal,
    reset,
  }
}
