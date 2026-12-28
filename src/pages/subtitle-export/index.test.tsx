import type { PartRow } from '@/features/subtitle-export'
import {
  useSubtitleExport,
  type UseSubtitleExportResult,
} from '@/features/subtitle-export/hooks/useSubtitleExport'
import SubtitleExportContent from '@/pages/subtitle-export'
import { renderWithProviders } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/subtitle-export/hooks/useSubtitleExport', () => ({
  useSubtitleExport: vi.fn(),
}))

const PART: PartRow = {
  cid: 11,
  page: 1,
  part: 'P1',
  defaultTitle: 'T P1',
  duration: 120,
  selected: true,
  subtitles: null,
  subtitlesStatus: 'loaded',
  subtitlesErrorKey: null,
  selectedLans: ['zh-CN'],
}

const SUBS = [
  { lan: 'zh-CN', lanDoc: '中文', isAi: true, subtitleUrl: '//cdn/zh.json' },
]

function mockHook(overrides: Partial<UseSubtitleExportResult> = {}) {
  const value: UseSubtitleExportResult = {
    url: '',
    setUrl: vi.fn(),
    loadStatus: 'idle',
    loadError: null,
    videoTitle: null,
    parts: [],
    outputDir: 'C:\\out',
    outputDirOverridden: false,
    saveStatus: 'idle',
    results: {},
    savedCount: 0,
    failedCount: 0,
    summary: null,
    canSave: false,
    handleLoad: vi.fn(),
    togglePart: vi.fn(),
    toggleLan: vi.fn(),
    retrySubtitles: vi.fn(),
    handlePickOutputDir: vi.fn(),
    handleResetOutputDir: vi.fn(),
    handleSave: vi.fn(),
    handleReveal: vi.fn(),
    reset: vi.fn(),
    ...overrides,
  }
  vi.mocked(useSubtitleExport).mockReturnValue(value)
  return value
}

beforeEach(() => {
  vi.mocked(useSubtitleExport).mockReset()
})

describe('SubtitleExportContent', () => {
  it('renders the title and description', () => {
    mockHook()
    renderWithProviders(<SubtitleExportContent />)
    expect(screen.getByText('subtitleExport.title')).toBeInTheDocument()
    expect(screen.getByText('subtitleExport.description')).toBeInTheDocument()
  })

  it('lists each part and its languages', () => {
    mockHook({
      videoTitle: 'T',
      parts: [{ ...PART, subtitles: SUBS }],
    })
    renderWithProviders(<SubtitleExportContent />)
    expect(screen.getByTestId('subtitle-export-part-11')).toBeInTheDocument()
    expect(
      screen.getByTestId('subtitle-export-lan-11-zh-CN'),
    ).toBeInTheDocument()
    expect(screen.getByText('中文')).toBeInTheDocument()
  })

  it('shows the login-required message with a retry button', () => {
    mockHook({
      videoTitle: 'T',
      parts: [
        {
          ...PART,
          subtitles: null,
          subtitlesStatus: 'error',
          subtitlesErrorKey: 'video.subtitle_login_required',
        },
      ],
    })
    renderWithProviders(<SubtitleExportContent />)
    expect(
      screen.getByText('video.subtitle_login_required'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('subtitle-export-retry-11')).toBeInTheDocument()
  })

  it('disables a part without subtitles', () => {
    mockHook({
      videoTitle: 'T',
      parts: [{ ...PART, subtitles: [], selected: false, selectedLans: [] }],
    })
    renderWithProviders(<SubtitleExportContent />)
    expect(
      screen.getByText('video.subtitle_none_available'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('subtitle-export-part-11')).toBeDisabled()
  })

  it('marks each language with its save result', () => {
    mockHook({
      videoTitle: 'T',
      saveStatus: 'done',
      parts: [{ ...PART, subtitles: SUBS }],
      results: {
        '11:zh-CN': { status: 'failed', error: 'video.file_exists' },
      },
      failedCount: 1,
      summary: 'subtitleExport.summary_mixed',
    })
    renderWithProviders(<SubtitleExportContent />)
    expect(
      screen.getByTestId('subtitle-export-result-11-zh-CN'),
    ).toHaveAttribute('data-status', 'failed')
    expect(screen.getByText('video.file_exists')).toBeInTheDocument()
  })

  it('disables save and hides reveal until something is saved', () => {
    mockHook({ canSave: false })
    renderWithProviders(<SubtitleExportContent />)
    expect(screen.getByTestId('subtitle-export-save')).toBeDisabled()
    expect(screen.getByTestId('subtitle-export-reveal')).toHaveClass(
      'invisible',
    )
  })

  it('keeps the language checkboxes enabled while the part is unselected', async () => {
    const { toggleLan } = mockHook({
      videoTitle: 'T',
      parts: [{ ...PART, subtitles: SUBS, selected: false, selectedLans: [] }],
    })
    const { user } = renderWithProviders(<SubtitleExportContent />)
    expect(screen.getByTestId('subtitle-export-part-11')).not.toBeChecked()
    const lan = screen.getByTestId('subtitle-export-lan-11-zh-CN')
    expect(lan).toBeEnabled()
    expect(lan).not.toBeChecked()
    await user.click(lan)
    expect(toggleLan).toHaveBeenCalledWith(11, 'zh-CN')
  })

  it('marks a saved language and shows reveal', () => {
    mockHook({
      videoTitle: 'T',
      saveStatus: 'done',
      parts: [{ ...PART, subtitles: SUBS }],
      results: {
        '11:zh-CN': { status: 'saved', path: 'C:\\out\\T P1.zh-CN.srt' },
      },
      savedCount: 1,
    })
    renderWithProviders(<SubtitleExportContent />)
    expect(
      screen.getByTestId('subtitle-export-result-11-zh-CN'),
    ).toHaveAttribute('data-status', 'saved')
    expect(screen.getByText('subtitleExport.saved')).toBeInTheDocument()
    expect(screen.getByTestId('subtitle-export-reveal')).not.toHaveClass(
      'invisible',
    )
  })
})
