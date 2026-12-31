import { TooltipProvider } from '@/shared/animate-ui/radix/tooltip'
import { renderWithProviders } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DanmakuSection } from './DanmakuSection'

function setup(checked: boolean, disabled = false) {
  const onCheckedChange = vi.fn()
  const result = renderWithProviders(
    <TooltipProvider delayDuration={0}>
      <DanmakuSection
        checked={checked}
        disabled={disabled}
        page={2}
        onCheckedChange={onCheckedChange}
      />
    </TooltipProvider>,
  )
  return { ...result, onCheckedChange }
}

describe('DanmakuSection', () => {
  it('toggles the per-part checkbox on', async () => {
    const { user, onCheckedChange } = setup(false)
    const box = screen.getByTestId('part-danmaku-2')
    expect(box).not.toBeChecked()
    await user.click(box)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })

  it('reports checked state and blocks clicks while disabled', async () => {
    const { user, onCheckedChange } = setup(true, true)
    const box = screen.getByTestId('part-danmaku-2')
    expect(box).toBeChecked()
    expect(box).toBeDisabled()
    await user.click(box)
    expect(onCheckedChange).not.toHaveBeenCalled()
  })

  it('shows the burn-in tooltip on hover', async () => {
    const { user, container } = setup(false)
    await user.hover(container.querySelector('svg.lucide-info')!)
    expect(
      await screen.findByText('video.danmaku_burn_in_tooltip'),
    ).toBeInTheDocument()
  })
})
