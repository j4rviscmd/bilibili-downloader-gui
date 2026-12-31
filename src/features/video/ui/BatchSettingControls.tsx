import type { RootState } from '@/app/store'
import { useSelector } from '@/app/store'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AUDIO_LADDER_IDS,
  LAN_ALL,
  LOGIN_REQUIRED_VIDEO_IDS,
  QUALITY_AUTO,
  SUBTITLE_LANGUAGES,
  VIDEO_LADDER_IDS,
  VIP_AUDIO_IDS,
  VIP_VIDEO_IDS,
} from '@/features/video/lib/batchSettings'
import {
  AUDIO_QUALITIES_MAP,
  VIDEO_QUALITIES_MAP,
} from '@/features/video/lib/constants'
import { cn } from '@/lib/utils'
import type { SubtitleConfig } from '@/shared/queue'
import { Check, ChevronDown, FolderOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const label = (id: number) =>
  VIDEO_QUALITIES_MAP[id] ?? AUDIO_QUALITIES_MAP[id] ?? String(id)

/**
 * Single-select batch dropdown. Options only — semantics (target value,
 * auto-adjust) are explained by the help popover, not inside the menu.
 */
function BatchDropdown({
  label,
  value,
  options,
  onSelect,
  disabled = false,
  testId,
}: {
  label: string
  value: string
  disabled?: boolean
  testId?: string
  options: {
    id: number
    label: string
    disabled?: boolean
    disabledReason?: string
  }[]
  onSelect: (id: number) => void
}) {
  return (
    <div className="flex flex-col">
      <span className="text-muted-foreground mb-1 text-[11px] font-semibold">
        {label}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          aria-label={label}
          data-testid={testId}
          className="bg-card hover:bg-muted data-[state=open]:border-brand-strong/40 inline-flex h-10 items-center justify-between gap-2 rounded-lg border px-3 text-[13px] font-semibold disabled:opacity-50"
        >
          <span className="max-w-60 truncate">{value || '—'}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          {options.map((o) => (
            <DropdownMenuItem
              key={o.id}
              disabled={o.disabled}
              title={o.disabled ? o.disabledReason : undefined}
              onClick={() => onSelect(o.id)}
              className="flex justify-between gap-4"
            >
              <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <span>{o.label}</span>
                {o.disabledReason && (
                  <span className="text-muted-foreground text-[10px] font-semibold">
                    {o.disabledReason}
                  </span>
                )}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function VideoQualityTargetSelect({
  value,
  onSelect,
}: {
  value: string | null
  onSelect: (id: number) => void
}) {
  const { t } = useTranslation()
  const isLoggedIn = useSelector((state: RootState) => state.user.data.isLogin)
  const isVip = useSelector(
    (state: RootState) => state.user.data.vipStatus === true,
  )
  const target = value != null ? Number(value) : null
  return (
    <BatchDropdown
      testId="batch-quality-trigger"
      label={t('video.quality_label')}
      value={target != null ? label(target) : t('search.quality_auto')}
      options={[
        { id: QUALITY_AUTO, label: t('search.quality_auto') },
        ...VIDEO_LADDER_IDS.map((id) => {
          const vipGated = !isVip && VIP_VIDEO_IDS.has(id)
          const needsLogin = !isLoggedIn && LOGIN_REQUIRED_VIDEO_IDS.has(id)
          return {
            id,
            label: label(id),
            // Static gating only: the option list is a target picker and
            // the backend resolves each part best-effort, so per-video
            // availability never disables tiers.
            disabled: vipGated || needsLogin,
            disabledReason: vipGated
              ? t('search.reason_vip')
              : needsLogin
                ? t('search.reason_login')
                : undefined,
          }
        }),
      ]}
      onSelect={onSelect}
    />
  )
}

export function AudioQualityTargetSelect({
  value,
  onSelect,
}: {
  value: string | null
  onSelect: (id: number) => void
}) {
  const { t } = useTranslation()
  const isVip = useSelector(
    (state: RootState) => state.user.data.vipStatus === true,
  )
  const target = value != null ? Number(value) : null
  return (
    <BatchDropdown
      testId="batch-audio-trigger"
      label={t('video.audio_quality_label')}
      value={target != null ? label(target) : t('search.quality_auto')}
      options={[
        { id: QUALITY_AUTO, label: t('search.quality_auto') },
        ...AUDIO_LADDER_IDS.map((id) => {
          const vipGated = !isVip && VIP_AUDIO_IDS.has(id)
          return {
            id,
            label: label(id),
            disabled: vipGated,
            disabledReason: vipGated ? t('search.reason_vip') : undefined,
          }
        }),
      ]}
      onSelect={onSelect}
    />
  )
}

export function SubtitleTargetSelect({
  value,
  fallbackMode,
  hardDefaultLans,
  onChange,
}: {
  value: SubtitleConfig | null
  fallbackMode: SubtitleConfig['mode']
  hardDefaultLans: readonly string[]
  onChange: (config: SubtitleConfig) => void
}) {
  const { t } = useTranslation()
  // Note: language items below derive their next selection from THIS
  // list — their check/priority badges render from it, so under the fallback
  // the first click turns the mirrored default into the stored pick;
  // only the mode items re-derive from the stored target instead.
  const displaySubMode = value?.mode ?? fallbackMode
  const displaySubLangs =
    value?.selectedLans ??
    (fallbackMode === 'soft'
      ? [LAN_ALL]
      : fallbackMode === 'hard'
        ? [...hardDefaultLans]
        : [])
  const modeLabel = t(
    displaySubMode === 'soft'
      ? 'video.subtitle_soft'
      : displaySubMode === 'hard'
        ? 'video.subtitle_hard'
        : 'video.subtitle_off',
  )
  // Fixed-list labels keep the trigger consistent with the dropdown
  // even before subtitles are fetched (the lazy fetch hasn't landed yet).
  const langLabels = displaySubLangs.map((l) =>
    l === LAN_ALL
      ? t('search.subtitle_all_langs')
      : (SUBTITLE_LANGUAGES.find((s) => s.lan === l)?.label ?? l),
  )
  const shownSub =
    displaySubMode === 'off'
      ? modeLabel
      : `${modeLabel} ${langLabels.join(displaySubMode === 'soft' ? ' + ' : ' → ')}`

  return (
    <div className="flex flex-col">
      <span className="text-muted-foreground mb-1 text-[11px] font-semibold">
        {t('video.subtitle')}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t('video.subtitle')}
          data-testid="batch-subtitle-trigger"
          className="bg-card hover:bg-muted data-[state=open]:border-brand-strong/40 inline-flex h-10 items-center justify-between gap-2 rounded-lg border px-3 text-[13px] font-semibold disabled:opacity-50"
        >
          <span className="max-w-60 truncate">{shownSub || '—'}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-96 w-64 overflow-y-auto"
        >
          {(['off', 'soft', 'hard'] as const).map((mode) => (
            <DropdownMenuItem
              key={mode}
              data-testid={`batch-submode-${mode}`}
              onSelect={(e) => {
                // Keep the menu open: switching the mode immediately
                // re-renders the language section (check icon ↔ 優先度 N).
                e.preventDefault()
              }}
              onClick={() => {
                // Soft embeds a language set: selecting it always
                // resets to all languages (hard's priority list and
                // off-state pending picks are not an embed subset).
                // Hard burns one language: the wildcard is
                // meaningless there, so it is dropped; with no
                // explicit picks left, hard seeds the settings'
                // priority list.
                // Derive explicit picks from the STORED target, not
                // the display fallback: before any pick the display
                // mirrors the settings default, and treating that as
                // explicit picks would drop the wildcard tail that
                // the seed branch below exists to keep.
                const explicit = (value?.selectedLans ?? []).filter(
                  (l) => l !== LAN_ALL,
                )
                const langs =
                  mode === 'off'
                    ? []
                    : mode === 'hard'
                      ? explicit.length > 0
                        ? explicit
                        : [...hardDefaultLans]
                      : [LAN_ALL]
                onChange({ mode, selectedLans: langs })
              }}
              className={cn(
                'flex justify-between gap-4',
                displaySubMode === mode &&
                  'text-brand-strong dark:text-brand font-bold',
              )}
            >
              <span>
                {t(
                  mode === 'off'
                    ? 'video.subtitle_off'
                    : mode === 'soft'
                      ? 'video.subtitle_soft'
                      : 'video.subtitle_hard',
                )}
              </span>
              {displaySubMode === mode && (
                <span className="text-muted-foreground text-[10px] font-semibold">
                  <Check className="size-3" aria-hidden />
                </span>
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          {/* All-languages sentinel: bilibili's AI set exceeds the
              fixed list (ar/pt…), so "everything" can only be
              expressed as a wildcard, not as an enumeration. Soft-sub
              only: hard-sub burns exactly ONE language, and a wildcard
              there would burn an unpredictable one per part. Picking a
              specific language replaces it. */}
          {displaySubMode === 'soft' && (
            <DropdownMenuItem
              key={LAN_ALL}
              onSelect={(e) => e.preventDefault()}
              onClick={() => {
                const newLangs = displaySubLangs.includes(LAN_ALL)
                  ? []
                  : [LAN_ALL]
                onChange({ mode: 'soft', selectedLans: newLangs })
              }}
              className={cn(
                'flex justify-between gap-4',
                displaySubLangs.includes(LAN_ALL) &&
                  'text-brand-strong dark:text-brand font-bold',
              )}
            >
              <span>{t('search.subtitle_all_langs')}</span>
              {displaySubLangs.includes(LAN_ALL) && (
                <span className="text-muted-foreground text-[10px] font-semibold">
                  <Check className="size-3" aria-hidden />
                </span>
              )}
            </DropdownMenuItem>
          )}
          {SUBTITLE_LANGUAGES.map(({ lan, label }) => {
            const idx = displaySubLangs.indexOf(lan)
            const selected = idx >= 0
            return (
              <DropdownMenuItem
                key={lan}
                onSelect={(e) => {
                  // Keep the menu open: language selection is
                  // multi-select in one visit.
                  e.preventDefault()
                }}
                onClick={() => {
                  let newLangs: string[]
                  if (selected) {
                    newLangs = displaySubLangs.filter((l) => l !== lan)
                  } else if (displaySubMode === 'hard') {
                    // Hard's wildcard is the fallback tail of a
                    // priority list: insert before it (same rule as
                    // the settings picker) so the pick gets a real
                    // priority slot instead of wiping the list.
                    const next = [...displaySubLangs]
                    const wildIdx = next.indexOf(LAN_ALL)
                    next.splice(wildIdx === -1 ? next.length : wildIdx, 0, lan)
                    newLangs = next
                  } else {
                    // Soft: the wildcard means "everything", so a
                    // specific pick replaces it.
                    newLangs = displaySubLangs.includes(LAN_ALL)
                      ? [lan]
                      : [...displaySubLangs, lan]
                  }
                  // While mode is "off", a language click only
                  // stores the pending selection (mockup behavior:
                  // pre-select then pick a mode) — off-with-languages
                  // is meaningless until a mode activates it.
                  onChange({
                    mode: displaySubMode ?? 'soft',
                    selectedLans: newLangs,
                  })
                }}
                className={cn(
                  'flex justify-between gap-4',
                  selected && 'text-brand-strong dark:text-brand font-bold',
                )}
              >
                <span>{label}</span>
                {selected && (
                  <span className="text-muted-foreground text-[10px] font-semibold">
                    {displaySubMode === 'soft' ? (
                      <Check className="size-3" aria-hidden />
                    ) : (
                      t('search.subtitle_priority', {
                        count: idx + 1,
                      })
                    )}
                  </span>
                )}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function DanmakuTargetSelect({
  value,
  fallback,
  onChange,
}: {
  value: boolean | null
  fallback: boolean
  onChange: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const display = value ?? fallback
  const items = [
    { id: 'on', value: true, label: t('video.danmaku_batch_on') },
    { id: 'off', value: false, label: t('video.danmaku_batch_off') },
  ] as const
  const currentLabel =
    items.find((item) => item.value === display)?.label ?? items[0].label

  return (
    <div className="flex flex-col">
      <span className="text-muted-foreground mb-1 text-[11px] font-semibold">
        {t('video.danmaku')}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t('video.danmaku')}
          data-testid="batch-danmaku-trigger"
          data-value={display ? 'on' : 'off'}
          className="bg-card hover:bg-muted data-[state=open]:border-brand-strong/40 inline-flex h-10 items-center justify-between gap-2 rounded-lg border px-3 text-[13px] font-semibold disabled:opacity-50"
        >
          <span className="max-w-60 truncate">{currentLabel}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {items.map((item) => (
            <DropdownMenuItem
              key={item.id}
              data-testid={`batch-danmaku-${item.id}`}
              onClick={() => onChange(item.value)}
              className={cn(
                'flex justify-between gap-4',
                display === item.value &&
                  'text-brand-strong dark:text-brand font-bold',
              )}
            >
              <span>{item.label}</span>
              {display === item.value && (
                <span className="text-muted-foreground text-[10px] font-semibold">
                  <Check className="size-3" aria-hidden />
                </span>
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function OutputDirPicker({
  value,
  onPick,
  onReset,
  disabled = false,
}: {
  value: string
  onPick: () => Promise<void>
  onReset?: () => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col">
      <span className="text-muted-foreground mb-1 text-[11px] font-semibold">
        {t('search.output_dir_label')}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="batch-output-dir-button"
          disabled={disabled}
          onClick={() => void onPick()}
          className="bg-card hover:bg-muted inline-flex h-10 max-w-70 items-center gap-1.5 rounded-lg border px-3 text-left text-[12px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50"
        >
          <FolderOpen className="size-3.5 shrink-0 opacity-60" aria-hidden />
          <span className="truncate font-mono text-[11px] font-normal">
            {value || '—'}
          </span>
        </button>
        {onReset && (
          <button
            type="button"
            data-testid="batch-output-dir-reset"
            disabled={disabled}
            onClick={onReset}
            className="text-muted-foreground hover:text-foreground text-[11px] font-medium underline disabled:pointer-events-none disabled:opacity-50"
          >
            {t('search.output_dir_reset')}
          </button>
        )}
      </div>
    </div>
  )
}
