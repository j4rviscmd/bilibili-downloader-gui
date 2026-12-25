import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LogoRectStage, type LogoRectStageProps } from './LogoRectStage'

const SIZE = { width: 1920, height: 1080 }
const BOUNDS = {
  left: 0,
  top: 0,
  right: 960,
  bottom: 540,
  width: 960,
  height: 540,
  x: 0,
  y: 0,
  toJSON: () => ({}),
}

function pointer(
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  clientX: number,
  clientY: number,
): void {
  fireEvent(
    target,
    new MouseEvent(type, {
      clientX,
      clientY,
      button: 0,
      bubbles: true,
      cancelable: true,
    }),
  )
}

function renderStage(overrides: Partial<LogoRectStageProps> = {}) {
  const props: LogoRectStageProps = {
    frameUrl: 'blob:frame',
    size: SIZE,
    rects: [],
    selected: -1,
    onAdd: vi.fn(),
    onMove: vi.fn(),
    onSelect: vi.fn(),
    onLoad: vi.fn(),
    ...overrides,
  }
  const utils = render(<LogoRectStage {...props} />)
  const stage = utils.container.firstElementChild as HTMLElement
  return { ...utils, props, stage }
}

describe('LogoRectStage', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      BOUNDS,
    )
  })

  it('shows the placeholder without a frame', () => {
    const { getByText, queryByRole } = renderStage({ frameUrl: null })

    expect(getByText('delogo.stagePlaceholder')).toBeInTheDocument()
    expect(queryByRole('img')).toBeNull()
  })

  it('dragging on the image calls onAdd once with video px', () => {
    const { props, stage } = renderStage()

    pointer(stage, 'pointerdown', 240, 270)
    pointer(stage, 'pointermove', 480, 405)
    pointer(stage, 'pointerup', 480, 405)

    expect(props.onAdd).toHaveBeenCalledTimes(1)
    expect(props.onAdd).toHaveBeenCalledWith({ x: 480, y: 540, w: 480, h: 270 })
    expect(props.onMove).not.toHaveBeenCalled()
  })

  it('a click without drag does not add a box', () => {
    const { props, stage } = renderStage()

    pointer(stage, 'pointerdown', 100, 100)
    pointer(stage, 'pointerup', 100, 100)
    pointer(stage, 'pointerdown', 200, 200)
    pointer(stage, 'pointermove', 202, 202)
    pointer(stage, 'pointerup', 202, 202)

    expect(props.onAdd).not.toHaveBeenCalled()
  })

  it('dragging a box calls onMove with the moved rect', () => {
    const origin = { x: 480, y: 540, w: 480, h: 270 }
    const { container, props, stage } = renderStage({
      rects: [origin],
      selected: 0,
    })
    const box = container.querySelector('[data-box-index="0"]') as HTMLElement

    pointer(box, 'pointerdown', 360, 405)
    pointer(stage, 'pointermove', 408, 405)
    pointer(stage, 'pointerup', 408, 405)

    expect(props.onSelect).toHaveBeenCalledWith(0)
    expect(props.onMove).toHaveBeenCalledWith(0, {
      ...origin,
      x: origin.x + 96,
    })
    expect(props.onAdd).not.toHaveBeenCalled()
  })

  it('a 3px drag is a click, a 4px drag starts a box', () => {
    const { props, stage } = renderStage()

    pointer(stage, 'pointerdown', 240, 270)
    pointer(stage, 'pointermove', 243, 270)
    pointer(stage, 'pointerup', 243, 270)
    expect(props.onAdd).not.toHaveBeenCalled()

    pointer(stage, 'pointerdown', 240, 270)
    pointer(stage, 'pointermove', 244, 270)
    pointer(stage, 'pointerup', 244, 270)

    expect(props.onAdd).toHaveBeenCalledTimes(1)
    expect(props.onAdd).toHaveBeenCalledWith({ x: 480, y: 540, w: 8, h: 4 })
  })

  it('drawing shows a dashed preview that becomes the box on release', () => {
    const { container, props, stage } = renderStage()

    pointer(stage, 'pointerdown', 240, 270)
    pointer(stage, 'pointermove', 480, 405)
    const preview = container.querySelector(
      '.pointer-events-none',
    ) as HTMLElement
    expect(preview.style.left).toBe('25%')
    expect(preview.style.top).toBe('50%')
    expect(preview.style.width).toBe('25%')
    expect(preview.style.height).toBe('25%')
    expect(props.onAdd).not.toHaveBeenCalled()

    pointer(stage, 'pointerup', 480, 405)

    expect(container.querySelector('.pointer-events-none')).toBeNull()
    expect(props.onAdd).toHaveBeenCalledTimes(1)
  })

  it('a box follows the pointer while dragged and snaps back when cancelled', () => {
    const origin = { x: 480, y: 540, w: 480, h: 270 }
    const { container, props, stage } = renderStage({
      rects: [origin],
      selected: 0,
    })
    const box = container.querySelector('[data-box-index="0"]') as HTMLElement

    pointer(box, 'pointerdown', 360, 405)
    pointer(stage, 'pointermove', 600, 405)
    expect(box.style.left).toBe('50%')
    expect(props.onMove).not.toHaveBeenCalled()

    pointer(stage, 'pointerup', 600, 405)
    expect(props.onMove).toHaveBeenCalledWith(0, { ...origin, x: 960 })

    pointer(box, 'pointerdown', 360, 405)
    pointer(stage, 'pointermove', 480, 405)
    expect(box.style.left).toBe('37.5%')
    fireEvent(stage, new MouseEvent('pointercancel', { bubbles: true }))
    expect(box.style.left).toBe('25%')
    expect(props.onMove).toHaveBeenCalledTimes(1)
  })

  it('keeps updating a started drag when the pointer returns near its start', () => {
    const origin = { x: 480, y: 540, w: 480, h: 270 }
    const { container, props, stage } = renderStage({
      rects: [origin],
      selected: 0,
    })
    const box = container.querySelector('[data-box-index="0"]') as HTMLElement

    pointer(box, 'pointerdown', 360, 405)
    pointer(stage, 'pointermove', 600, 405)
    pointer(stage, 'pointermove', 362, 405)
    pointer(stage, 'pointerup', 362, 405)

    expect(props.onMove).toHaveBeenCalledWith(0, { ...origin, x: origin.x + 4 })
  })

  it('cancels a box drag when history changes the box at its index', () => {
    const dragged = { x: 480, y: 540, w: 480, h: 270 }
    const other = { x: 10, y: 10, w: 100, h: 50 }
    const { container, props, stage, rerender } = renderStage({
      rects: [other, dragged],
      selected: 1,
    })
    const box = container.querySelector('[data-box-index="1"]') as HTMLElement

    pointer(box, 'pointerdown', 360, 405)
    pointer(stage, 'pointermove', 600, 405)
    rerender(<LogoRectStage {...props} rects={[dragged, other]} selected={1} />)
    pointer(stage, 'pointerup', 600, 405)

    expect(props.onMove).not.toHaveBeenCalled()
  })

  it('clicking a box selects it without moving', () => {
    const { container, props } = renderStage({
      rects: [{ x: 480, y: 540, w: 480, h: 270 }],
      selected: -1,
    })
    const box = container.querySelector('[data-box-index="0"]') as HTMLElement

    pointer(box, 'pointerdown', 360, 405)
    pointer(box, 'pointerup', 361, 406)

    expect(props.onSelect).toHaveBeenCalledWith(0)
    expect(props.onMove).not.toHaveBeenCalled()
  })

  it('ignores pointer input while disabled or before the frame size is known', () => {
    const locked = renderStage({ disabled: true })
    pointer(locked.stage, 'pointerdown', 240, 270)
    pointer(locked.stage, 'pointermove', 480, 405)
    pointer(locked.stage, 'pointerup', 480, 405)
    expect(locked.props.onAdd).not.toHaveBeenCalled()

    const unknown = renderStage({ size: { width: 0, height: 0 } })
    pointer(unknown.stage, 'pointerdown', 240, 270)
    pointer(unknown.stage, 'pointermove', 480, 405)
    pointer(unknown.stage, 'pointerup', 480, 405)
    expect(unknown.props.onAdd).not.toHaveBeenCalled()
  })

  it('a cancelled drag adds nothing', () => {
    const { props, stage } = renderStage()

    pointer(stage, 'pointerdown', 240, 270)
    pointer(stage, 'pointermove', 480, 405)
    fireEvent(stage, new MouseEvent('pointercancel', { bubbles: true }))

    expect(props.onAdd).not.toHaveBeenCalled()
    expect(stage.querySelector('[data-box-index]')).toBeNull()
  })

  it('image load reports the video size', () => {
    const { props } = renderStage()
    const img = screen.getByRole('img', { name: 'delogo.logoPosition' })
    Object.defineProperty(img, 'naturalWidth', { value: 1920 })
    Object.defineProperty(img, 'naturalHeight', { value: 1080 })

    fireEvent.load(img)

    expect(props.onLoad).toHaveBeenCalledWith({ width: 1920, height: 1080 })
  })

  it('sizes the stage by the frame aspect ratio, capped in height', () => {
    const portrait = renderStage({ size: { width: 1080, height: 1920 } })
    expect(parseFloat(portrait.stage.style.aspectRatio)).toBe(0.5625)
    expect(portrait.stage.style.maxWidth).toBe('min(100%, 33.75vh)')

    const landscape = renderStage({ size: { width: 1920, height: 1080 } })
    expect(parseFloat(landscape.stage.style.aspectRatio)).toBeCloseTo(16 / 9)
    expect(landscape.stage.style.maxWidth).toBe('min(100%, 106.67vh)')

    const unknown = renderStage({ size: { width: 0, height: 0 } })
    expect(parseFloat(unknown.stage.style.aspectRatio)).toBeCloseTo(16 / 9)
  })

  it('boxes render at the video-px ratio with a numbered chip', () => {
    const { container } = renderStage({
      rects: [
        { x: 960, y: 540, w: 384, h: 108 },
        { x: 10, y: 10, w: 100, h: 50 },
      ],
      selected: 1,
    })
    const first = container.querySelector('[data-box-index="0"]') as HTMLElement
    const second = container.querySelector(
      '[data-box-index="1"]',
    ) as HTMLElement

    expect(first.style.left).toBe('50%')
    expect(first.style.top).toBe('50%')
    expect(first.style.width).toBe('20%')
    expect(first.style.height).toBe('10%')
    expect(first.textContent).toBe('① 384×108')
    expect(second.className).toContain('border-dashed')
    expect(first.className).not.toContain('border-dashed')
  })
})
