import { TooltipProvider } from '@/shared/animate-ui/radix/tooltip'
import type { Progress } from '@/shared/ui/Progress'
import {
  createPartDownloadStatus,
  mockInvoke,
  renderWithProviders,
} from '@/test/test-utils'
import { error as logError } from '@tauri-apps/plugin-log'
import { screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  PartDownloadProgress,
  type PartDownloadStatus,
} from './PartDownloadProgress'

/** Builds a Progress stage entry. */
function stage(overrides: Partial<Progress> = {}): Progress {
  return {
    downloadId: 'dl-1-p1',
    deltaTime: 1,
    filesize: 45.6,
    downloaded: 12.3,
    transferRate: 512,
    percentage: 50,
    elapsedTime: 10,
    isComplete: false,
    stage: 'audio',
    ...overrides,
  }
}

/** Builds an idle PartDownloadStatus with per-test overrides. */
const createMockStatus = (overrides: Partial<PartDownloadStatus> = {}) =>
  createPartDownloadStatus({ downloadId: 'dl-1-p1', ...overrides })

/** Renders the component inside the TooltipProvider its stage icons need. */
function setup(
  status: PartDownloadStatus,
  onCancel?: () => void,
  extraProps: Partial<ComponentProps<typeof PartDownloadProgress>> = {},
) {
  return renderWithProviders(
    <TooltipProvider>
      <PartDownloadProgress
        status={status}
        onCancel={onCancel}
        {...extraProps}
      />
    </TooltipProvider>,
  )
}

describe('PartDownloadProgress', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Component chains .catch() on invoke's return
    mockInvoke.mockResolvedValue(undefined)
  })

  it('renders nothing for a part with no activity', () => {
    const { container } = setup(createMockStatus())

    expect(container.innerHTML).toBe('')
  })

  it('shows the pending state with a cancel action', async () => {
    const onCancel = vi.fn()
    const { user: actor } = setup(
      createMockStatus({ isPending: true }),
      onCancel,
    )

    expect(screen.getByText('video.download_pending')).toBeInTheDocument()

    await actor.click(screen.getByRole('button', { name: 'actions.cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('omits the cancel button when no handler is provided', () => {
    setup(createMockStatus({ isPending: true }))

    expect(
      screen.queryByRole('button', { name: 'actions.cancel' }),
    ).not.toBeInTheDocument()
  })

  it('shows the Mosaic indicator next to a stage icon until its first event', () => {
    // Running with only an audio entry: audio shows numbers, video still
    // waits in its fetch/speed-check window with the indicator
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [stage({ stage: 'audio', percentage: 10 })],
      }),
    )

    expect(screen.getByText('10')).toBeInTheDocument()
    // The indicator wrapper (Mosaic) appears in exactly the waiting column
    const indicators = document.querySelectorAll('.flex-1.justify-center')
    expect(indicators).toHaveLength(1)
  })

  it('shows no indicator once both download stages report progress', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'audio', percentage: 30 }),
          stage({ stage: 'video', percentage: 40 }),
        ],
      }),
    )

    expect(document.querySelector('.flex-1.justify-center')).toBeNull()
  })

  it('renders per-stage progress while downloading', async () => {
    const onCancel = vi.fn()
    const { user: actor } = setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'audio', percentage: 50 }),
          stage({ stage: 'video', percentage: 75, transferRate: 1536 }),
        ],
      }),
      onCancel,
    )

    // Both stage percentages and the MB/s formatting appear
    expect(screen.getByText('50')).toBeInTheDocument()
    expect(screen.getByText('1.5MB/s')).toBeInTheDocument()
    // Both stages show their downloaded/total sizes
    expect(screen.getAllByText('12.3')).toHaveLength(2)
    expect(screen.getAllByText('45.6')).toHaveLength(2)
    // Merge waits until audio and video both finish
    expect(screen.getByText('video.stage_merge:')).toBeInTheDocument()
    expect(screen.getByText('video.stage_waiting')).toBeInTheDocument()

    // The icon cancel button is the only button in the downloading row
    await actor.click(screen.getByRole('button'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('disables cancellation during the merge stage', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'video', percentage: 100 }),
          stage({ stage: 'merge', percentage: 40 }),
        ],
      }),
      vi.fn(),
    )

    expect(screen.getByText('video.stage_merge')).toBeInTheDocument()
    expect(screen.getByText('video.stage_merge')).toHaveClass(
      '@max-[7.5rem]:hidden',
    )
    expect(screen.getByText('40%')).toBeInTheDocument()
    // Killing ffmpeg mid-merge races the final write, so no cancel control
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('disables cancellation and follows the ticking % during merge-fallback', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'video', percentage: 100 }),
          // Stale near-0% entry left when the backend switched to the AAC
          // re-encode fallback — the live fallback entry must win.
          stage({ stage: 'merge', percentage: 0 }),
          stage({ stage: 'merge-fallback', percentage: 40 }),
        ],
      }),
      vi.fn(),
    )

    expect(screen.getByText('video.stage_merge')).toBeInTheDocument()
    expect(screen.getByText('40%')).toBeInTheDocument()
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
    // The fallback is the same ffmpeg merge stage: no cancel control
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the complete state with open/reveal actions', async () => {
    const { user: actor } = setup(
      createMockStatus({
        isComplete: true,
        outputPath: '/downloads/video.mp4',
      }),
    )

    expect(screen.getByText('video.download_complete')).toBeInTheDocument()

    await actor.click(screen.getByRole('button', { name: 'video.open_file' }))
    expect(mockInvoke).toHaveBeenCalledWith('open_file', {
      path: '/downloads/video.mp4',
    })
  })

  it('maps a known backend error code to its translation key', () => {
    setup(createMockStatus({ hasError: true, errorMessage: 'ERR::DISK_FULL' }))

    expect(screen.getByText('video.disk_full')).toBeInTheDocument()
  })

  it('shows the raw message for unknown errors and a generic label for none', () => {
    const { rerender } = setup(
      createMockStatus({ hasError: true, errorMessage: 'boom' }),
    )
    expect(screen.getByText('boom')).toBeInTheDocument()

    // No store context is needed, so a bare rerender is safe here
    rerender(
      <TooltipProvider>
        <PartDownloadProgress status={createMockStatus({ hasError: true })} />
      </TooltipProvider>,
    )
    expect(screen.getByText('video.download_failed_part')).toBeInTheDocument()
  })

  it('shows the cancelling state in place of the pending row', () => {
    setup(createMockStatus({ isPending: true, isCancelling: true }))

    expect(screen.getByText('video.download_cancelling')).toBeInTheDocument()
    expect(screen.queryByText('video.download_pending')).not.toBeInTheDocument()
  })

  it('prefers the complete view when cancel lands after a finished merge', () => {
    setup(createMockStatus({ isComplete: true, isCancelled: true }))

    expect(screen.getByText('video.download_complete')).toBeInTheDocument()
    expect(
      screen.queryByText('video.download_cancelled'),
    ).not.toBeInTheDocument()
  })

  it('reveals the finished file in the folder', async () => {
    mockInvoke.mockResolvedValue(undefined)
    const { user: actor } = setup(
      createMockStatus({
        isComplete: true,
        outputPath: '/downloads/video.mp4',
      }),
    )

    await actor.click(screen.getByRole('button', { name: 'video.open_folder' }))

    expect(mockInvoke).toHaveBeenCalledWith('reveal_in_folder', {
      path: '/downloads/video.mp4',
    })
  })

  it('swallows an open_file rejection through the logger', async () => {
    mockInvoke.mockRejectedValueOnce(new Error('no association'))
    const { user: actor } = setup(
      createMockStatus({
        isComplete: true,
        outputPath: '/downloads/video.mp4',
      }),
    )

    // Must not throw out of the click handler
    await actor.click(screen.getByRole('button', { name: 'video.open_file' }))

    expect(logError).toHaveBeenCalledWith(
      '[FE] Failed to open file: Error: no association',
    )
  })

  it('swallows a reveal_in_folder rejection through the logger', async () => {
    mockInvoke.mockRejectedValueOnce(new Error('finder error'))
    const { user: actor } = setup(
      createMockStatus({
        isComplete: true,
        outputPath: '/downloads/video.mp4',
      }),
    )

    await actor.click(screen.getByRole('button', { name: 'video.open_folder' }))

    expect(logError).toHaveBeenCalledWith(
      '[FE] Failed to reveal in folder: Error: finder error',
    )
  })

  it('renders the subtitle stage as a fourth column with rate and sizes', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'audio', percentage: 100 }),
          stage({ stage: 'video', percentage: 100 }),
          stage({
            stage: 'subtitle',
            percentage: 50,
            transferRate: 312,
            filesizeBytes: 675_840,
            downloadedBytes: 337_920,
          }),
        ],
      }),
    )

    expect(screen.getByLabelText('video.stage_subtitle')).toBeInTheDocument()
    expect(screen.getAllByText('100')).toHaveLength(2)
    expect(screen.getByText('50')).toBeInTheDocument()
    expect(screen.getByText('312KB/s')).toBeInTheDocument()
    expect(screen.getByText('330kb/660kb')).toBeInTheDocument()
  })

  it('leaves the subtitle column empty until the stage reports', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [stage({ stage: 'audio' }), stage({ stage: 'video' })],
      }),
    )

    expect(screen.queryByLabelText('video.stage_subtitle')).toBeNull()
    expect(screen.getByText('video.stage_merge:')).toBeInTheDocument()
    expect(screen.getByText('video.stage_waiting')).toBeInTheDocument()
  })

  it('renders the danmaku stage column with rate and sizes', () => {
    const { container } = setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'audio', percentage: 100 }),
          stage({ stage: 'video', percentage: 100 }),
          stage({
            stage: 'danmaku',
            percentage: 100,
            transferRate: 118,
            filesizeBytes: 121_036,
            downloadedBytes: 121_036,
          }),
        ],
      }),
    )

    expect(screen.getByLabelText('video.stage_danmaku')).toBeInTheDocument()
    expect(screen.getByText('118KB/s')).toBeInTheDocument()
    expect(screen.getByText('118.2kb/118.2kb')).toBeInTheDocument()
    const grid = container.querySelector('.grid-cols-5')
    expect(grid?.children).toHaveLength(4)
    expect(
      grid?.children[2].querySelector('[aria-label="video.stage_danmaku"]'),
    ).not.toBeNull()
  })

  it('packs the present stage columns forward without an empty subtitle cell', () => {
    const { container } = setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [stage({ stage: 'audio' }), stage({ stage: 'video' })],
      }),
    )

    const grid = container.querySelector('.grid-cols-5')
    expect(grid?.children).toHaveLength(3)
  })

  it('fills all five cells when subtitle and danmaku are both present', () => {
    const { container } = setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'audio' }),
          stage({ stage: 'video' }),
          stage({ stage: 'subtitle', percentage: 50 }),
          stage({ stage: 'danmaku', percentage: 100 }),
        ],
      }),
    )

    const grid = container.querySelector('.grid-cols-5')
    expect(grid?.children).toHaveLength(5)
    expect(
      grid?.children[2].querySelector('[aria-label="video.stage_subtitle"]'),
    ).not.toBeNull()
    expect(
      grid?.children[3].querySelector('[aria-label="video.stage_danmaku"]'),
    ).not.toBeNull()
  })

  it('leaves the danmaku column out until the stage reports', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [stage({ stage: 'audio' }), stage({ stage: 'video' })],
      }),
    )

    expect(screen.queryByLabelText('video.stage_danmaku')).toBeNull()
  })

  it('hides the merge label below the column width but keeps its state', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [stage({ stage: 'audio' }), stage({ stage: 'video' })],
      }),
    )

    expect(screen.getByText('video.stage_merge:')).toHaveClass(
      '@max-[7.5rem]:hidden',
    )
    expect(screen.getByText('video.stage_waiting')).toBeInTheDocument()
  })

  it('hides the merge label during the merging state but keeps the status', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'audio', percentage: 100 }),
          stage({ stage: 'video', percentage: 100 }),
        ],
      }),
    )

    expect(screen.getByText('video.stage_merge')).toHaveClass(
      '@max-[7.5rem]:hidden',
    )
    expect(screen.getByText('video.stage_merging')).toBeInTheDocument()
  })

  it('shows merge progress beside the finished subtitle stage', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'audio', percentage: 100 }),
          stage({ stage: 'video', percentage: 100 }),
          stage({
            stage: 'subtitle',
            percentage: 100,
            filesizeBytes: 675_840,
            downloadedBytes: 675_840,
          }),
          stage({ stage: 'merge', percentage: 30 }),
        ],
      }),
    )

    expect(screen.getByLabelText('video.stage_subtitle')).toBeInTheDocument()
    expect(screen.getByText('video.stage_merge')).toBeInTheDocument()
    expect(screen.getByText('30%')).toBeInTheDocument()
    expect(screen.getAllByText('100')).toHaveLength(3)
  })

  it('hides subtitle sizes until the total is known', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({
            stage: 'subtitle',
            percentage: 0,
            transferRate: 312,
            filesizeBytes: null,
            downloadedBytes: null,
          }),
        ],
      }),
    )

    expect(screen.getByText('312KB/s')).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
    expect(screen.queryByText(/kb\//)).toBeNull()
  })

  it('formats subtitle sizes in MB from one mebibyte', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({
            stage: 'subtitle',
            percentage: 75,
            filesizeBytes: 2_097_152,
            downloadedBytes: 1_572_864,
          }),
        ],
      }),
    )

    expect(screen.getByText('1.5mb/2mb')).toBeInTheDocument()
  })

  it('formats sub-mebibyte sizes in KB with one decimal', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({
            stage: 'subtitle',
            percentage: 50,
            filesizeBytes: 3_072,
            downloadedBytes: 1_536,
          }),
        ],
      }),
    )

    expect(screen.getByText('1.5kb/3kb')).toBeInTheDocument()
  })

  it('keeps sizes in KB just below one mebibyte', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({
            stage: 'subtitle',
            percentage: 50,
            filesizeBytes: 1_048_575,
            downloadedBytes: 524_287,
          }),
        ],
      }),
    )

    expect(screen.getByText('512kb/1024kb')).toBeInTheDocument()
  })

  it('scales both sizes by the unit of the total', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({
            stage: 'subtitle',
            percentage: 25,
            filesizeBytes: 2_097_152,
            downloadedBytes: 524_288,
          }),
        ],
      }),
    )

    expect(screen.getByText('0.5mb/2mb')).toBeInTheDocument()
  })

  it('keeps the subtitle and merge columns in the video-only layout', () => {
    setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'video', percentage: 100 }),
          stage({
            stage: 'subtitle',
            percentage: 50,
            filesizeBytes: 675_840,
            downloadedBytes: 337_920,
          }),
          stage({ stage: 'merge', percentage: 30 }),
        ],
      }),
      undefined,
      { hasEmbeddedAudio: true },
    )

    expect(screen.getByLabelText('video.stage_subtitle')).toBeInTheDocument()
    expect(screen.getByText('330kb/660kb')).toBeInTheDocument()
    expect(screen.getAllByText('30%')).toHaveLength(2)
  })

  it('keeps the danmaku column in the video-only layout', () => {
    const { container } = setup(
      createMockStatus({
        isDownloading: true,
        progressEntries: [
          stage({ stage: 'video', percentage: 100 }),
          stage({
            stage: 'danmaku',
            percentage: 100,
            filesizeBytes: 121_036,
            downloadedBytes: 121_036,
          }),
          stage({ stage: 'merge', percentage: 30 }),
        ],
      }),
      undefined,
      { hasEmbeddedAudio: true },
    )

    expect(screen.getByLabelText('video.stage_danmaku')).toBeInTheDocument()
    expect(screen.getByText('118.2kb/118.2kb')).toBeInTheDocument()
    expect(container.querySelector('.grid-cols-5')?.children).toHaveLength(3)
  })
})
