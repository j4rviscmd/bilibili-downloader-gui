import { Kbd, KbdGroup } from '@/components/ui/kbd'

// Kbd's muted default vanishes on the brand-strong button fill; chips stay
// sub-label scale (h-3.5/9px) and faint (70% fg, 10% bg) under the label.
const kbdClassName =
  'bg-brand-foreground/10 text-brand-foreground/70 h-3.5 px-1 text-[9px]'

export function DownloadShortcutHint() {
  return (
    <KbdGroup
      aria-hidden="true"
      className="text-brand-foreground/70 text-[9px]"
    >
      <Kbd className={kbdClassName}>Ctrl</Kbd>+
      <Kbd className={kbdClassName}>Enter</Kbd>
    </KbdGroup>
  )
}

export default DownloadShortcutHint
