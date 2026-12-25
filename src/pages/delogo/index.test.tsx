import {
  useDelogo,
  type UseDelogoResult,
} from '@/features/delogo/hooks/useDelogo'
import DelogoContent from '@/pages/delogo'
import { renderWithProviders } from '@/test/test-utils'
import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/delogo/hooks/useDelogo', () => ({
  useDelogo: vi.fn(),
}))

const RECT = { x: 10, y: 20, w: 100, h: 50 }
const FRAME = {
  url: 'blob:frame',
  size: { width: 1920, height: 1080 },
  timeSec: 1,
}

function mockUseDelogo(overrides: Partial<UseDelogoResult> = {}) {
  const value: UseDelogoResult = {
    inputPath: null,
    outputPath: null,
    status: 'idle',
    progress: null,
    elapsedSec: 0,
    remainingSec: null,
    frame: null,
    frameError: null,
    durationSec: null,
    seekTime: 0,
    seekMax: 0,
    rects: [],
    selected: -1,
    canUndo: false,
    canRedo: false,
    handleBrowse: vi.fn(),
    handleChooseOutput: vi.fn(),
    handleSeek: vi.fn(),
    handleFrameLoad: vi.fn(),
    handleReveal: vi.fn(),
    handleRemove: vi.fn(),
    reset: vi.fn(),
    addRect: vi.fn(),
    updateRect: vi.fn(),
    selectRect: vi.fn(),
    deleteRect: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    ...overrides,
  }
  vi.mocked(useDelogo).mockReturnValue(value)
  return value
}

function renderPage() {
  return renderWithProviders(<DelogoContent />, { route: '/delogo' })
}

describe('DelogoContent (page + DelogoForm wiring)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the page header and sets the document title', () => {
    mockUseDelogo()

    renderPage()

    expect(screen.getByText('delogo.title')).toBeInTheDocument()
    expect(screen.getByText('delogo.description')).toBeInTheDocument()
    expect(document.title).toBe('delogo.title - app.title')
  })

  it('shows the empty state and disables every box action at first', () => {
    mockUseDelogo()

    renderPage()

    expect(screen.getByText('delogo.stagePlaceholder')).toBeInTheDocument()
    expect(screen.getByText('delogo.noFileSelected')).toBeInTheDocument()
    expect(screen.getByText('delogo.noOutputSelected')).toBeInTheDocument()
    expect(screen.getByText('delogo.shortcutHint')).toBeInTheDocument()
    expect(screen.getByText('delogo.remove').closest('button')).toBeDisabled()
    expect(screen.getByText('delogo.undo').closest('button')).toBeDisabled()
    expect(screen.getByText('delogo.redo').closest('button')).toBeDisabled()
    expect(
      screen.getByText('delogo.deleteBox').closest('button'),
    ).toBeDisabled()
    for (const input of document.querySelectorAll('input[type="number"]')) {
      expect(input).toBeDisabled()
    }
  })

  it('hides the stage placeholder once a frame is loaded', () => {
    mockUseDelogo({
      frame: FRAME,
      durationSec: 100,
      seekTime: 1,
      inputPath: '/in/movie.mp4',
    })

    renderPage()

    expect(screen.queryByText('delogo.stagePlaceholder')).toBeNull()
    expect(
      screen.getByRole('img', { name: 'delogo.logoPosition' }),
    ).toHaveAttribute('src', 'blob:frame')
    expect(screen.getByText('delogo.unitPx')).toBeInTheDocument()
    expect(screen.getByText('delogo.remove').closest('button')).toBeDisabled()
  })

  it('stops the seek slider 0.1s before the end of the video', () => {
    mockUseDelogo({
      frame: FRAME,
      durationSec: 100,
      seekTime: 50,
      seekMax: 99.9,
    })

    renderPage()

    const thumb = screen.getByRole('slider')
    expect(thumb).toHaveAttribute('aria-valuenow', '50')
    expect(thumb).toHaveAttribute('aria-valuemax', '99.9')
  })

  it('seeking with the slider forwards the stepped time', async () => {
    const value = mockUseDelogo({
      frame: FRAME,
      durationSec: 100,
      seekTime: 50,
      seekMax: 99.9,
    })

    const { user } = renderPage()
    screen.getByRole('slider').focus()
    await user.keyboard('{ArrowRight}')

    expect(value.handleSeek).toHaveBeenCalledWith(50.1)
  })

  it('enables remove once input, output, and boxes are set and forwards the click', async () => {
    const value = mockUseDelogo({
      inputPath: '/in/movie.mp4',
      outputPath: '/out/movie_delogo.mp4',
      frame: FRAME,
      rects: [RECT],
      selected: 0,
    })

    const { user } = renderPage()
    expect(screen.getByText('① 100×50')).toBeInTheDocument()
    const xInput = screen.getByLabelText('delogo.x')
    expect(xInput).toHaveValue(10)
    const remove = screen.getByText('delogo.remove').closest('button')!
    expect(remove).toBeEnabled()
    await user.click(remove)

    expect(value.handleRemove).toHaveBeenCalledTimes(1)
  })

  it('forwards undo, redo, and delete to the hook', async () => {
    const value = mockUseDelogo({
      frame: FRAME,
      rects: [RECT],
      selected: 0,
      canUndo: true,
      canRedo: true,
    })

    const { user } = renderPage()
    await user.click(screen.getByText('delogo.undo').closest('button')!)
    await user.click(screen.getByText('delogo.redo').closest('button')!)
    await user.click(screen.getByText('delogo.deleteBox').closest('button')!)

    expect(value.undo).toHaveBeenCalledTimes(1)
    expect(value.redo).toHaveBeenCalledTimes(1)
    expect(value.deleteRect).toHaveBeenCalledWith(0)
  })

  it('commits the first typed digit of a box field and coalesces the rest', () => {
    const value = mockUseDelogo({ frame: FRAME, rects: [RECT], selected: 0 })

    renderPage()

    const xInput = screen.getByLabelText('delogo.x')
    xInput.focus()
    fireEvent.change(xInput, { target: { value: '1' } })
    fireEvent.change(xInput, { target: { value: '15' } })

    expect(value.updateRect).toHaveBeenNthCalledWith(
      1,
      0,
      { ...RECT, x: 1 },
      true,
    )
    expect(value.updateRect).toHaveBeenNthCalledWith(
      2,
      0,
      { ...RECT, x: 15 },
      false,
    )
  })

  it('clearing a box field leaves the box unchanged', () => {
    const value = mockUseDelogo({ frame: FRAME, rects: [RECT], selected: 0 })

    renderPage()

    const xInput = screen.getByLabelText('delogo.x')
    xInput.focus()
    fireEvent.change(xInput, { target: { value: '' } })

    expect((xInput as HTMLInputElement).value).toBe('')
    expect(value.updateRect).not.toHaveBeenCalled()
  })

  it('stops out-of-range box fields at the frame edges', () => {
    const updateRect = vi.fn()
    mockUseDelogo({
      frame: FRAME,
      rects: [RECT],
      selected: 0,
      updateRect,
    })

    renderPage()

    for (const [label, text] of [
      ['delogo.x', '0'],
      ['delogo.x', '9999'],
      ['delogo.y', '9999'],
      ['delogo.width', '9999'],
      ['delogo.height', '-3'],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: text },
      })
    }

    const committed = updateRect.mock.calls.map(
      (call) => call[1] as typeof RECT,
    )
    expect(committed).toMatchObject([
      { x: 1 },
      { x: 1918 },
      { y: 1078 },
      { w: 1909 },
      { h: 1 },
    ])
    for (const { x, y, w, h } of committed) {
      expect(x).toBeGreaterThanOrEqual(1)
      expect(y).toBeGreaterThanOrEqual(1)
      expect(x + w).toBeLessThanOrEqual(1919)
      expect(y + h).toBeLessThanOrEqual(1079)
    }
  })

  it('drops the typed draft on blur and shows the box value again', () => {
    mockUseDelogo({ frame: FRAME, rects: [RECT], selected: 0 })

    renderPage()

    const xInput = screen.getByLabelText('delogo.x')
    xInput.focus()
    fireEvent.change(xInput, { target: { value: '9999' } })
    expect(xInput).toHaveValue(9999)

    fireEvent.blur(xInput)

    expect(xInput).toHaveValue(10)
  })

  it('keeps the slider usable to retry after a frame extraction error', () => {
    mockUseDelogo({
      inputPath: '/in/movie.mp4',
      frameError: 'delogo.error.frame_extract_failed',
      durationSec: 100,
    })

    renderPage()

    expect(
      screen.getByText('delogo.error.frame_extract_failed'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('delogo.seekLabel')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('shows progress and disables remove, the file pickers and clear while running', () => {
    mockUseDelogo({
      inputPath: '/in/movie.mp4',
      outputPath: '/out/movie_delogo.mp4',
      frame: FRAME,
      durationSec: 100,
      rects: [RECT],
      selected: 0,
      status: 'removing',
      canUndo: true,
      canRedo: true,
      progress: { progress: 42, currentTimeSec: 5, totalDurationSec: 12 },
      elapsedSec: 5,
      remainingSec: 7,
    })

    renderPage()

    expect(screen.getByText('42%')).toBeInTheDocument()
    expect(screen.getByText('delogo.removing').closest('button')).toBeDisabled()
    expect(screen.getByText('delogo.browse').closest('button')).toBeDisabled()
    expect(
      screen.getByText('delogo.chooseOutput').closest('button'),
    ).toBeDisabled()
    expect(screen.getByText('delogo.clear').closest('button')).toBeDisabled()
    expect(screen.getByText('delogo.undo').closest('button')).toBeDisabled()
    expect(screen.getByText('delogo.redo').closest('button')).toBeDisabled()
    expect(
      screen.getByText('delogo.deleteBox').closest('button'),
    ).toBeDisabled()
    expect(screen.getByLabelText('delogo.x')).toBeDisabled()
    expect(screen.getByLabelText('delogo.seekLabel')).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('undo resets a focused box field so the next edit creates a checkpoint', () => {
    const value = mockUseDelogo({
      frame: FRAME,
      rects: [RECT],
      selected: 0,
      canUndo: true,
    })

    renderPage()

    const xInput = screen.getByLabelText('delogo.x')
    xInput.focus()
    fireEvent.change(xInput, { target: { value: '20' } })
    expect(value.updateRect).toHaveBeenLastCalledWith(
      0,
      { ...RECT, x: 20 },
      true,
    )

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(value.undo).toHaveBeenCalledTimes(1)
    expect(xInput).toHaveValue(10)

    fireEvent.change(xInput, { target: { value: '30' } })
    expect(value.updateRect).toHaveBeenLastCalledWith(
      0,
      { ...RECT, x: 30 },
      true,
    )
  })

  it('allows another run after a failed one', () => {
    mockUseDelogo({
      inputPath: '/in/movie.mp4',
      outputPath: '/out/movie_delogo.mp4',
      frame: FRAME,
      rects: [RECT],
      selected: 0,
      status: 'error',
    })

    renderPage()

    expect(screen.getByText('delogo.remove').closest('button')).toBeEnabled()
    expect(
      screen.getByText('delogo.openFolder').closest('button'),
    ).toBeDisabled()
  })

  it('keeps remove off after success and reveals the output from the folder button', async () => {
    const value = mockUseDelogo({
      inputPath: '/in/movie.mp4',
      outputPath: '/out/movie_delogo.mp4',
      frame: FRAME,
      rects: [RECT],
      selected: 0,
      status: 'success',
      progress: { progress: 100, currentTimeSec: 100, totalDurationSec: 100 },
      elapsedSec: 12,
    })

    const { user } = renderPage()
    expect(screen.getByText('delogo.remove').closest('button')).toBeDisabled()
    const openFolder = screen.getByText('delogo.openFolder').closest('button')!
    expect(openFolder).toBeEnabled()
    await user.click(openFolder)

    expect(value.handleReveal).toHaveBeenCalledTimes(1)
    expect(value.handleRemove).not.toHaveBeenCalled()
  })
})
