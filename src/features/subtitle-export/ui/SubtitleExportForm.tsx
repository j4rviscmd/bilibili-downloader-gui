import { OutputDirPicker } from '@/features/video'
import { Checkbox } from '@/shared/animate-ui/radix/checkbox'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import type { TFunction } from 'i18next'
import {
  Captions,
  CircleCheck,
  CircleX,
  FolderOpen,
  Loader2,
  RotateCcw,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSubtitleExport } from '../hooks/useSubtitleExport'
import type { PartRow, SubtitleExportResult } from '../types'

function AiBadge() {
  return (
    <span className="rounded bg-blue-100 px-1 text-[10px] text-blue-700 dark:bg-blue-900 dark:text-blue-300">
      AI
    </span>
  )
}

type PartRowItemProps = {
  row: PartRow
  results: Record<string, SubtitleExportResult>
  disabled: boolean
  t: TFunction
  onTogglePart: (cid: number) => void
  onToggleLan: (cid: number, lan: string) => void
  onRetry: (cid: number) => Promise<void>
}

function PartRowItem({
  row,
  results,
  disabled,
  t,
  onTogglePart,
  onToggleLan,
  onRetry,
}: PartRowItemProps) {
  const loading = row.subtitlesStatus === 'loading'
  const noSubtitles =
    row.subtitlesStatus === 'loaded' && row.subtitles?.length === 0
  const failed = row.subtitlesStatus === 'error'
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center gap-3">
        <Checkbox
          data-testid={`subtitle-export-part-${row.cid}`}
          aria-label={`P${row.page} ${row.part}`}
          checked={row.selected}
          disabled={disabled || loading || noSubtitles || failed}
          onCheckedChange={() => onTogglePart(row.cid)}
        />
        <span className="bg-secondary text-secondary-foreground rounded px-1.5 py-0.5 text-[11px] font-semibold">
          P{row.page}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium select-text">
          {row.part}
        </span>
        {loading && (
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs whitespace-nowrap">
            <Loader2 className="size-3.5 animate-spin" />
            {t('subtitleExport.loading')}
          </span>
        )}
        {noSubtitles && (
          <span className="text-muted-foreground text-xs whitespace-nowrap">
            {t('video.subtitle_none_available')}
          </span>
        )}
        {failed && (
          <span className="flex items-center gap-2">
            <span className="text-destructive text-xs">
              {t(row.subtitlesErrorKey ?? 'subtitleExport.subtitlesLoadFailed')}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              data-testid={`subtitle-export-retry-${row.cid}`}
              onClick={() => void onRetry(row.cid)}
            >
              {t('subtitleExport.retry')}
            </Button>
          </span>
        )}
      </div>
      {row.subtitles && row.subtitles.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          {row.subtitles.map((sub) => {
            const result = results[`${row.cid}:${sub.lan}`]
            return (
              <div key={sub.lan} className="flex flex-col gap-0.5">
                <div className="flex min-h-[22px] items-center gap-2">
                  <Checkbox
                    id={`subtitle-export-lan-${row.cid}-${sub.lan}`}
                    data-testid={`subtitle-export-lan-${row.cid}-${sub.lan}`}
                    checked={row.selectedLans.includes(sub.lan)}
                    disabled={disabled}
                    onCheckedChange={() => onToggleLan(row.cid, sub.lan)}
                  />
                  <Label
                    htmlFor={`subtitle-export-lan-${row.cid}-${sub.lan}`}
                    className="flex items-center gap-1"
                  >
                    {sub.lanDoc}
                    {sub.isAi && <AiBadge />}
                  </Label>
                  {result?.status === 'saving' && (
                    <Loader2 className="text-muted-foreground size-3.5 animate-spin" />
                  )}
                  {result?.status === 'saved' && (
                    <span
                      className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400"
                      data-testid={`subtitle-export-result-${row.cid}-${sub.lan}`}
                      data-status="saved"
                    >
                      <CircleCheck className="size-3.5" />
                      {t('subtitleExport.saved')}
                    </span>
                  )}
                  {result?.status === 'failed' && (
                    <span
                      className="text-destructive flex items-center gap-1 text-xs"
                      data-testid={`subtitle-export-result-${row.cid}-${sub.lan}`}
                      data-status="failed"
                    >
                      <CircleX className="size-3.5" />
                      {t('subtitleExport.failed')}
                    </span>
                  )}
                </div>
                {result?.status === 'failed' && result.error && (
                  <p className="text-destructive pl-6 text-xs select-text">
                    {result.error}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function SubtitleExportForm() {
  const { t } = useTranslation()
  const {
    url,
    setUrl,
    loadStatus,
    loadError,
    videoTitle,
    parts,
    outputDir,
    outputDirOverridden,
    saveStatus,
    results,
    savedCount,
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
  } = useSubtitleExport()
  const isSaving = saveStatus === 'saving'
  const busy = loadStatus === 'loading' || isSaving
  const partsLoading = parts.some((row) => row.subtitlesStatus === 'loading')

  return (
    <div className="flex flex-col gap-3">
      <section className="overflow-hidden rounded-lg border p-3">
        <h2 className="mb-3 text-sm font-medium">{t('subtitleExport.url')}</h2>
        <div className="flex items-center gap-3">
          <Input
            data-testid="subtitle-export-url"
            className="select-text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !busy && url.trim()) void handleLoad()
            }}
            placeholder={t('subtitleExport.urlPlaceholder')}
            disabled={busy}
          />
          <Button
            variant="outline"
            data-testid="subtitle-export-load"
            disabled={busy || !url.trim()}
            onClick={() => void handleLoad()}
          >
            {loadStatus === 'loading' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Captions className="size-4" />
            )}
            {loadStatus === 'loading'
              ? t('subtitleExport.loading')
              : t('subtitleExport.load')}
          </Button>
        </div>
        {loadError && (
          <p className="text-destructive mt-2 text-sm select-text">
            {loadError}
          </p>
        )}
      </section>

      {videoTitle && (
        <section className="overflow-hidden rounded-lg border p-3">
          <h2 className="mb-1 truncate text-sm font-medium select-text">
            {videoTitle}
          </h2>
          <p className="text-muted-foreground mb-3 text-xs">
            {t('subtitleExport.pageCount', { pageCount: parts.length })}
          </p>
          <div
            className="flex flex-col gap-2"
            data-testid="subtitle-export-parts"
            data-loading={partsLoading}
          >
            {parts.map((row) => (
              <PartRowItem
                key={row.cid}
                row={row}
                results={results}
                disabled={busy}
                t={t}
                onTogglePart={togglePart}
                onToggleLan={toggleLan}
                onRetry={retrySubtitles}
              />
            ))}
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-lg border p-3">
        <div data-testid="subtitle-export-output-dir">
          <OutputDirPicker
            value={outputDir}
            onPick={handlePickOutputDir}
            onReset={outputDirOverridden ? handleResetOutputDir : undefined}
            disabled={isSaving}
          />
        </div>
        <p className="text-muted-foreground mt-2 text-xs select-text">
          {t('subtitleExport.fileNameHint')}
        </p>
      </section>

      {summary && (
        <p
          className="flex items-center gap-2 text-sm"
          data-testid="subtitle-export-summary"
        >
          {savedCount > 0 ? (
            <CircleCheck className="size-4 text-green-600 dark:text-green-400" />
          ) : (
            <CircleX className="text-destructive size-4" />
          )}
          {summary}
        </p>
      )}

      <div className="flex items-center gap-3">
        <div className="ml-auto flex gap-3">
          <Button
            variant="outline"
            data-testid="subtitle-export-reveal"
            className={savedCount > 0 ? '' : 'invisible'}
            onClick={() => void handleReveal()}
          >
            <FolderOpen className="size-4" />
            {t('subtitleExport.openFolder')}
          </Button>
          <Button
            variant="ghost"
            data-testid="subtitle-export-clear"
            disabled={busy}
            onClick={reset}
          >
            <RotateCcw className="size-4" />
            {t('subtitleExport.clear')}
          </Button>
          <Button
            data-testid="subtitle-export-save"
            disabled={!canSave}
            onClick={() => void handleSave()}
          >
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Captions className="size-4" />
            )}
            {isSaving ? t('subtitleExport.saving') : t('subtitleExport.save')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default SubtitleExportForm
