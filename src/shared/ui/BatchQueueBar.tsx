import { Kbd, KbdGroup } from '@/components/ui/kbd'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { Button } from '@/shared/ui/button'
import { platform } from '@tauri-apps/plugin-os'
import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type Props = {
  count: number
  allSelected: boolean
  onToggleAll: () => void
  onAdd: () => void
  onRemove?: () => void
}

export function BatchQueueBar({
  count,
  allSelected,
  onToggleAll,
  onAdd,
  onRemove,
}: Props) {
  const { t } = useTranslation()
  // Why: platform() reads the OS plugin's injected global synchronously
  // (window.__TAURI_OS_PLUGIN_INTERNALS__) — no IPC command, no capability.
  const isMac = platform() === 'macos'
  const selectAllMod = isMac ? '⌘' : 'Ctrl'
  return (
    <div className="flex items-center gap-2" data-testid="batch-queue-bar">
      <span className="text-sm font-semibold">
        {t('batchQueue.selected_count', { count })}
      </span>
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="secondary"
              size="sm"
              data-testid="batch-select-all"
              onClick={onToggleAll}
            >
              {t(
                allSelected
                  ? 'batchQueue.deselect_all'
                  : 'batchQueue.select_all',
              )}
              <KbdGroup
                aria-hidden="true"
                className="text-muted-foreground gap-0.5 text-[9px]"
              >
                <Kbd className="bg-background h-3.5 px-1 text-[9px]">
                  {selectAllMod}
                </Kbd>
                <Kbd className="bg-background h-3.5 px-1 text-[9px]">A</Kbd>
              </KbdGroup>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" arrow>
            {t('batchQueue.select_all_hint')}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <Button size="sm" data-testid="batch-queue-add" onClick={onAdd}>
        <Download size={16} />
        {t('actions.download')}
      </Button>
      {onRemove && (
        <Button
          variant="destructive"
          size="sm"
          data-testid="batch-remove-favorites"
          onClick={onRemove}
        >
          {t('favorite.removeFromFolder')}
        </Button>
      )}
    </div>
  )
}
