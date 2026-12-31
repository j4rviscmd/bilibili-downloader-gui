import { Checkbox } from '@/shared/animate-ui/radix/checkbox'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { cn } from '@/shared/lib/utils'
import { Label } from '@/shared/ui/label'
import { Info } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'

type DanmakuSectionProps = {
  checked: boolean
  disabled: boolean
  page: number
  onCheckedChange: (checked: boolean) => void
}

export const DanmakuSection = memo(function DanmakuSection({
  checked,
  disabled,
  page,
  onCheckedChange,
}: DanmakuSectionProps) {
  const { t } = useTranslation()

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5">
        <span className="text-sm font-medium">{t('video.danmaku')}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Info className="text-muted-foreground h-4 w-4 cursor-help" />
          </TooltipTrigger>
          <TooltipContent side="right" className="max-w-xs text-xs">
            <p>{t('video.danmaku_burn_in_tooltip')}</p>
          </TooltipContent>
        </Tooltip>
      </div>
      <div className="flex min-h-[22px] items-center space-x-2">
        <Checkbox
          id={`part-danmaku-check-${page}`}
          disabled={disabled}
          checked={checked}
          data-testid={`part-danmaku-${page}`}
          onCheckedChange={(value) => onCheckedChange(value === true)}
        />
        <Label
          htmlFor={`part-danmaku-check-${page}`}
          className={cn('cursor-pointer', disabled && 'cursor-not-allowed')}
        >
          {t('video.danmaku_burn_in')}
        </Label>
      </div>
    </div>
  )
})
