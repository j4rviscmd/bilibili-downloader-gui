import { Checkbox } from '@/components/ui/checkbox'
import type { Playlist } from '@/features/playlist'
import { openDirectoryDialog } from '@/features/settings/lib/directoryDialog'
import {
  AudioQualityTargetSelect,
  BatchSelectAllButton,
  BatchSettingsShell,
  DanmakuTargetSelect,
  OutputDirPicker,
  QUALITY_AUTO,
  SubtitleTargetSelect,
  VideoQualityTargetSelect,
} from '@/features/video'
import type { QueueTargetSettings } from '@/shared/queue'
import { useTranslation } from 'react-i18next'

const RESERVED_WINDOWS_STEMS: Record<string, true> = {
  CON: true,
  PRN: true,
  AUX: true,
  NUL: true,
  COM1: true,
  COM2: true,
  COM3: true,
  COM4: true,
  COM5: true,
  COM6: true,
  COM7: true,
  COM8: true,
  COM9: true,
  LPT1: true,
  LPT2: true,
  LPT3: true,
  LPT4: true,
  LPT5: true,
  LPT6: true,
  LPT7: true,
  LPT8: true,
  LPT9: true,
}

const FORBIDDEN_CHARS = /[\\/:*?"<>|]/
const CONTROL_CHARS = /\p{Cc}/u
const WHITESPACE_CHARS = /\p{White_Space}/u
const TRIM_WHITESPACE = /^\p{White_Space}+|\p{White_Space}+$/gu

export function sanitizeFolderName(name: string): string {
  let collapsed = ''
  let inSpace = false
  for (const char of name) {
    const replaced =
      FORBIDDEN_CHARS.test(char) || CONTROL_CHARS.test(char) ? '-' : char
    if (WHITESPACE_CHARS.test(replaced)) {
      if (!inSpace) {
        collapsed += ' '
        inSpace = true
      }
    } else {
      collapsed += replaced
      inSpace = false
    }
  }
  let out = [...collapsed.replace(TRIM_WHITESPACE, '')].slice(0, 100).join('')
  while (out.endsWith('.') || out.endsWith(' ')) out = out.slice(0, -1)
  if (out === '') return '_playlist'
  const stem = out.split('.')[0].replace(/[a-z]/g, (ch) => ch.toUpperCase())
  if (RESERVED_WINDOWS_STEMS[stem]) out = `_${out}`
  return out
}

export function shownOutputPath(base: string, subdir: string | null): string {
  if (!subdir) return base
  const separator = base.includes('\\') ? '\\' : '/'
  const needsSeparator = base !== '' && !/[\\/]$/.test(base)
  return `${base}${needsSeparator ? separator : ''}${sanitizeFolderName(subdir)}`
}

export function PlaylistBatchSettings({
  fileCount,
  allSelected,
  onSelectAll,
  kind,
  playlistTitle,
  baseDir,
  fallbackMode,
  fallbackDanmaku,
  hardDefaultLans,
  value,
  onChange,
}: {
  fileCount: number
  allSelected: boolean
  onSelectAll: () => void
  kind: Playlist['kind']
  playlistTitle: string
  baseDir: string
  fallbackMode: 'off' | 'soft' | 'hard'
  fallbackDanmaku: boolean
  hardDefaultLans: readonly string[]
  value: QueueTargetSettings
  onChange: (patch: Partial<QueueTargetSettings>) => void
}) {
  const { t } = useTranslation()
  const base = value.outputDir ?? baseDir
  const shownPath = shownOutputPath(base, value.outputSubdir)

  return (
    <BatchSettingsShell
      testId="playlist-batch-settings"
      className="top-0"
      applies={t('playlist.batch_applies', { count: fileCount })}
      overrideTitle={t('playlist.help_override_title')}
      overrideBody={t('playlist.help_override_body')}
      actions={
        <BatchSelectAllButton
          allSelected={allSelected}
          onClick={onSelectAll}
          testId="batch-select-all"
        />
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pb-2.5">
          <p
            data-testid="playlist-output-hint"
            className="text-muted-foreground text-xs"
          >
            {t('playlist.output_folder_hint', { path: shownPath })}
          </p>
          <label className="flex items-center gap-2 text-[13px]">
            <Checkbox
              data-testid="playlist-subfolder-toggle"
              checked={value.outputSubdir !== null}
              onCheckedChange={(checked) =>
                onChange({
                  outputSubdir: checked === true ? playlistTitle : null,
                })
              }
            />
            {t(
              kind === 'space'
                ? 'playlist.output_subfolder_space'
                : 'playlist.output_subfolder',
            )}
          </label>
        </div>
      }
    >
      <VideoQualityTargetSelect
        value={value.videoQuality}
        onSelect={(id) =>
          onChange({
            videoQuality: id === QUALITY_AUTO ? null : String(id),
          })
        }
      />
      <AudioQualityTargetSelect
        value={value.audioQuality}
        onSelect={(id) =>
          onChange({
            audioQuality: id === QUALITY_AUTO ? null : String(id),
          })
        }
      />
      <SubtitleTargetSelect
        value={value.subtitle}
        fallbackMode={fallbackMode}
        hardDefaultLans={hardDefaultLans}
        onChange={(subtitle) => onChange({ subtitle })}
      />
      <DanmakuTargetSelect
        value={value.danmaku}
        fallback={fallbackDanmaku}
        onChange={(danmaku) => onChange({ danmaku })}
      />
      <OutputDirPicker
        value={base}
        onPick={async () => {
          const dir = await openDirectoryDialog(
            'search.output_dir_picker',
            base,
          )
          if (dir) onChange({ outputDir: dir })
        }}
        onReset={
          value.outputDir ? () => onChange({ outputDir: null }) : undefined
        }
      />
    </BatchSettingsShell>
  )
}

export default PlaylistBatchSettings
