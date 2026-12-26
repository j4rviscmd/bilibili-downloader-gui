import { Kbd } from '@/components/ui/kbd'
import { Slider } from '@/components/ui/slider'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { platform } from '@tauri-apps/plugin-os'
import {
  Eraser,
  FileUp,
  FolderOpen,
  Loader2,
  Redo2,
  RefreshCw,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { useDelogo } from '../hooks/useDelogo'
import { useDelogoShortcuts } from '../hooks/useDelogoShortcuts'
import { formatDuration } from '../lib/format'
import { clampRect } from '../lib/rect'
import type { LogoRect, VideoSize } from '../types'
import { LogoRectStage } from './LogoRectStage'

const EMPTY_SIZE: VideoSize = { width: 0, height: 0 }
const RECT_FIELDS = [
  { key: 'x', labelKey: 'delogo.x' },
  { key: 'y', labelKey: 'delogo.y' },
  { key: 'w', labelKey: 'delogo.width' },
  { key: 'h', labelKey: 'delogo.height' },
] as const

type RectFieldProps = {
  label: string
  value: number
  disabled: boolean
  resetKey: number
  onFocus: () => void
  onCommit: (raw: string) => void
}

function RectField({
  label,
  value,
  disabled,
  resetKey,
  onFocus,
  onCommit,
}: RectFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)

  useEffect(() => {
    setDraft(null)
  }, [resetKey])

  return (
    <label className="flex items-center gap-2 text-sm whitespace-nowrap">
      {label}
      <Input
        type="number"
        min={1}
        disabled={disabled}
        className="w-20 text-right tabular-nums"
        value={draft ?? value}
        onFocus={() => {
          setDraft(String(value))
          onFocus()
        }}
        onChange={(e) => {
          setDraft(e.target.value)
          onCommit(e.target.value)
        }}
        onBlur={() => setDraft(null)}
      />
    </label>
  )
}

export function DelogoForm() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const {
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
    seekMax,
    rects,
    selected,
    canUndo,
    canRedo,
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
  } = useDelogo()

  const editCommittedRef = useRef(true)
  const [fieldResetKey, setFieldResetKey] = useState(0)
  const size = frame?.size ?? EMPTY_SIZE
  const selectedRect = selected >= 0 ? rects[selected] : undefined
  // Why: platform() reads the OS plugin's injected global synchronously
  // (window.__TAURI_OS_PLUGIN_INTERNALS__) — no IPC command, no capability.
  const mod = platform() === 'macos' ? '⌘' : 'Ctrl'

  const isRemoving = status === 'removing'

  const handleUndo = () => {
    undo()
    editCommittedRef.current = false
    setFieldResetKey((n) => n + 1)
  }

  const handleRedo = () => {
    redo()
    editCommittedRef.current = false
    setFieldResetKey((n) => n + 1)
  }

  useDelogoShortcuts({
    isActive: pathname === '/delogo' && !isRemoving,
    onUndo: handleUndo,
    onRedo: handleRedo,
  })

  const isSuccess = status === 'success'
  const sliderDisabled = durationSec === null || isRemoving
  const canRemove =
    Boolean(inputPath) &&
    Boolean(outputPath) &&
    rects.length > 0 &&
    !isRemoving &&
    !isSuccess

  const commitField = (key: keyof LogoRect, raw: string) => {
    if (!selectedRect) return
    const parsed = Number.parseInt(raw, 10)
    if (Number.isNaN(parsed)) return
    updateRect(
      selected,
      clampRect({ ...selectedRect, [key]: parsed }, size),
      !editCommittedRef.current,
    )
    editCommittedRef.current = true
  }

  return (
    <div className="flex flex-col gap-3">
      <section className="overflow-hidden rounded-lg border p-3">
        <h2 className="mb-3 text-sm font-medium">{t('delogo.inputFile')}</h2>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            data-testid="delogo-browse"
            onClick={handleBrowse}
            disabled={isRemoving}
          >
            <FileUp className="size-4" />
            {t('delogo.browse')}
          </Button>
          {inputPath ? (
            <p
              className="text-muted-foreground min-w-0 flex-1 truncate text-sm select-text"
              title={inputPath}
            >
              {inputPath}
            </p>
          ) : (
            <span className="text-muted-foreground text-sm">
              {t('delogo.noFileSelected')}
            </span>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border p-3">
        <h2 className="mb-3 text-sm font-medium">{t('delogo.logoPosition')}</h2>
        <LogoRectStage
          frameUrl={frame?.url ?? null}
          size={size}
          disabled={isRemoving}
          rects={rects}
          selected={selected}
          onAdd={addRect}
          onMove={updateRect}
          onSelect={selectRect}
          onLoad={handleFrameLoad}
        />
        <div className="mt-3 flex items-center gap-3">
          <Slider
            data-testid="delogo-seek"
            min={0}
            max={seekMax}
            step={0.1}
            disabled={sliderDisabled}
            value={[Math.min(seekTime, seekMax)]}
            onValueChange={(values) => handleSeek(values[0] ?? seekTime)}
            aria-label={t('delogo.seekLabel')}
            className="flex-1"
          />
          <span className="text-sm whitespace-nowrap tabular-nums">
            {formatDuration(seekTime)} /{' '}
            {durationSec === null ? '--:--' : formatDuration(durationSec)}
          </span>
        </div>
        {frameError ? (
          <p className="text-destructive mt-2 text-sm">{frameError}</p>
        ) : null}
        <p className="text-muted-foreground mt-2 text-xs">
          {t('delogo.stageHint')}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-muted-foreground text-sm">
            {t('delogo.selectedBox')}
          </span>
          {RECT_FIELDS.map(({ key, labelKey }) => (
            <RectField
              key={key}
              label={t(labelKey)}
              value={selectedRect?.[key] ?? 0}
              disabled={isRemoving || selectedRect === undefined}
              resetKey={fieldResetKey}
              onFocus={() => {
                editCommittedRef.current = false
              }}
              onCommit={(raw) => commitField(key, raw)}
            />
          ))}
          <span className="text-muted-foreground text-xs">
            {t('delogo.unitPx', { width: size.width, height: size.height })}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-muted-foreground text-xs">
            <Trans
              i18nKey="delogo.shortcutHint"
              values={{ mod }}
              components={{ kbd: <Kbd /> }}
            />
          </span>
          <div className="ml-auto flex gap-3">
            {/* Why: disabled buttons are pointer-events: none, so each button is
                wrapped in a span for the tooltip trigger to receive hover. */}
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isRemoving || !canUndo}
                      data-testid="delogo-undo"
                      onClick={handleUndo}
                    >
                      <Undo2 className="size-4" />
                      {t('delogo.undo')}
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  {canUndo && !isRemoving ? (
                    <Trans
                      i18nKey="delogo.undoTooltip"
                      values={{ mod }}
                      components={{ kbd: <Kbd /> }}
                    />
                  ) : (
                    t(isRemoving ? 'delogo.removing' : 'delogo.nothingToUndo')
                  )}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isRemoving || !canRedo}
                      data-testid="delogo-redo"
                      onClick={handleRedo}
                    >
                      <Redo2 className="size-4" />
                      {t('delogo.redo')}
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  {canRedo && !isRemoving ? (
                    <Trans
                      i18nKey="delogo.redoTooltip"
                      values={{ mod }}
                      components={{ kbd: <Kbd /> }}
                    />
                  ) : (
                    t(isRemoving ? 'delogo.removing' : 'delogo.nothingToRedo')
                  )}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button
              variant="ghost"
              size="sm"
              disabled={isRemoving || selectedRect === undefined}
              data-testid="delogo-delete-box"
              onClick={() => {
                if (selected >= 0) deleteRect(selected)
              }}
            >
              <Trash2 className="size-4" />
              {t('delogo.deleteBox')}
            </Button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border p-3">
        <h2 className="mb-3 text-sm font-medium">{t('delogo.outputFile')}</h2>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            data-testid="delogo-choose-output"
            onClick={handleChooseOutput}
            disabled={!inputPath || isRemoving}
          >
            <FolderOpen className="size-4" />
            {t('delogo.chooseOutput')}
          </Button>
          {outputPath ? (
            <p
              className="text-muted-foreground min-w-0 flex-1 truncate text-sm select-text"
              title={outputPath}
            >
              {outputPath}
            </p>
          ) : (
            <span className="text-muted-foreground text-sm">
              {t('delogo.noOutputSelected')}
            </span>
          )}
        </div>
      </section>

      <div className="flex items-center gap-3">
        {(isRemoving || isSuccess) && progress ? (
          <>
            <div className="bg-primary/20 relative h-2 flex-1 overflow-hidden rounded-full">
              <div
                className="bg-primary h-full transition-[width] duration-1000 ease-linear"
                style={{ width: `${progress.progress}%` }}
              />
            </div>
            <span className="text-sm font-medium whitespace-nowrap tabular-nums">
              {Math.round(progress.progress)}%
            </span>
            <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
              {t('delogo.elapsed')} {formatDuration(elapsedSec)}
              {remainingSec !== null ? (
                <>
                  {' / '}
                  {t('delogo.remaining')} {formatDuration(remainingSec)}
                </>
              ) : null}
            </span>
          </>
        ) : null}
        <div className="ml-auto flex gap-3">
          {/* Note: keep this button mounted with `invisible`; the local E2E in
              delogo.local.e2e.ts waits for that class to drop. */}
          <Button
            variant="outline"
            onClick={handleReveal}
            disabled={!isSuccess || !outputPath}
            data-testid="delogo-reveal"
            className={isSuccess && outputPath ? '' : 'invisible'}
          >
            <FolderOpen className="size-4" />
            {t('delogo.openFolder')}
          </Button>
          <Button variant="ghost" onClick={reset} disabled={isRemoving}>
            <RefreshCw className="size-4" />
            {t('delogo.clear')}
          </Button>
          <Button
            onClick={handleRemove}
            disabled={!canRemove}
            data-testid="delogo-remove"
          >
            {isRemoving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Eraser className="size-4" />
            )}
            {isRemoving ? t('delogo.removing') : t('delogo.remove')}
          </Button>
        </div>
      </div>
    </div>
  )
}
