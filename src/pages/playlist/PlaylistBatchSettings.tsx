import { Checkbox } from '@/components/ui/checkbox'
import { openDirectoryDialog } from '@/features/settings/lib/directoryDialog'
import {
  AudioQualityTargetSelect,
  BatchSelectAllButton,
  BatchSettingsShell,
  OutputDirPicker,
  QUALITY_AUTO,
  SubtitleTargetSelect,
  VideoQualityTargetSelect,
} from '@/features/video'
import type { QueueTargetSettings } from '@/shared/queue'
import { useTranslation } from 'react-i18next'

export function PlaylistBatchSettings({
  fileCount,
  allSelected,
  onSelectAll,
  playlistTitle,
  baseDir,
  fallbackMode,
  hardDefaultLans,
  value,
  onChange,
}: {
  fileCount: number
  allSelected: boolean
  onSelectAll: () => void
  playlistTitle: string
  baseDir: string
  fallbackMode: 'off' | 'soft' | 'hard'
  hardDefaultLans: readonly string[]
  value: QueueTargetSettings
  onChange: (patch: Partial<QueueTargetSettings>) => void
}) {
  const { t } = useTranslation()
  const base = value.outputDir ?? baseDir
  const separator = base.includes('\\') ? '\\' : '/'
  const needsSeparator = base !== '' && !/[\\/]$/.test(base)
  const shownPath = value.outputSubdir
    ? `${base}${needsSeparator ? separator : ''}${value.outputSubdir}`
    : base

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
            {t('playlist.output_subfolder')}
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
