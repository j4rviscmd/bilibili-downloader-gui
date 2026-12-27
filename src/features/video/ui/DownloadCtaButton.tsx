import { Button } from '@/shared/ui/button'
import { Download } from 'lucide-react'
import type { ComponentProps } from 'react'
// Why: relative import — the '@/features/video' barrel re-exports this
// component, so importing it through that barrel would form a cycle.
import { DownloadShortcutHint } from './DownloadShortcutHint'

// Why: the two dock CTAs must stay visually identical, so variant/size/className
// are fixed here rather than passed by callers.
type Props = Omit<
  ComponentProps<typeof Button>,
  'children' | 'variant' | 'size' | 'asChild' | 'className'
> & {
  label: string
}

export function DownloadCtaButton({ label, ...buttonProps }: Props) {
  return (
    <Button
      size="sm"
      {...buttonProps}
      className="bg-brand-strong text-brand-foreground hover:bg-brand-strong/90 h-auto gap-2 py-2"
    >
      <Download aria-hidden className="size-5 shrink-0" />
      <span className="flex flex-col items-center gap-1">
        <span className="leading-none">{label}</span>
        {/* Decorative shortcut hint: aria-hidden keeps the button's
            accessible name at the label alone (screen readers,
            getByRole name matching). */}
        <DownloadShortcutHint />
      </span>
    </Button>
  )
}
