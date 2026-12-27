import { Kbd, KbdGroup } from '@/components/ui/kbd'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { platform } from '@tauri-apps/plugin-os'
import { Info, SlidersVertical } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export function BatchSelectAllButton({
  allSelected,
  onClick,
  testId,
}: {
  allSelected: boolean
  onClick: () => void
  testId?: string
}) {
  const { t } = useTranslation()
  // Why: platform() reads the OS plugin's injected global synchronously
  // (window.__TAURI_OS_PLUGIN_INTERNALS__) — no IPC command, no capability.
  const isMac = platform() === 'macos'
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={onClick}
      data-testid={testId}
    >
      {/* Stacked labels: the inactive one renders invisibly in the same
          grid cell, pinning the width to the wider of the two so the swap
          never shifts the toolbar layout. */}
      <span className="grid">
        <span aria-hidden="true" className="invisible [grid-area:1/1]">
          {allSelected ? t('video.select_all') : t('video.deselect_all')}
        </span>
        <span className="[grid-area:1/1]">
          {allSelected ? t('video.deselect_all') : t('video.select_all')}
        </span>
      </span>
      <KbdGroup
        aria-hidden="true"
        className="text-muted-foreground gap-0.5 text-[9px]"
      >
        <Kbd className="bg-background h-3.5 px-1 text-[9px]">
          {isMac ? '⌘' : 'Ctrl'}
        </Kbd>
        <Kbd className="bg-background h-3.5 px-1 text-[9px]">A</Kbd>
      </KbdGroup>
    </Button>
  )
}

export function BatchSettingsShell({
  applies,
  overrideTitle,
  overrideBody,
  actions,
  children,
  footer,
  testId,
  className,
}: {
  applies: string
  overrideTitle: string
  overrideBody: string
  actions?: ReactNode
  children: ReactNode
  footer?: ReactNode
  testId?: string
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div
      data-testid={testId}
      className={cn(
        'bg-card/95 sticky top-14 z-15 mt-3 rounded-xl border shadow-sm backdrop-blur',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <SlidersVertical className="text-brand size-3.5 shrink-0" aria-hidden />
        <span className="text-xs font-bold">{t('search.batch_title')}</span>
        <span className="text-muted-foreground text-[11px]">{applies}</span>
        <div className="ml-auto flex items-center gap-1.5">
          {actions}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('search.help_label')}
              >
                <Info className="size-4" aria-hidden />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-85 text-xs leading-relaxed"
            >
              <p className="font-semibold">{t('search.help_quality_title')}</p>
              <p className="text-muted-foreground mb-2">
                {t('search.help_quality_body')}
              </p>
              <p className="font-semibold">{t('search.help_subtitle_title')}</p>
              <p className="text-muted-foreground mb-2">
                {t('search.help_subtitle_body')}
              </p>
              <p className="font-semibold">{overrideTitle}</p>
              <p className="text-muted-foreground mb-2">{overrideBody}</p>
              <p className="font-semibold">{t('search.help_output_title')}</p>
              <p className="text-muted-foreground">
                {t('search.help_output_body')}
              </p>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2.5 border-t px-4 py-2.5">
        {children}
      </div>
      {footer}
    </div>
  )
}
