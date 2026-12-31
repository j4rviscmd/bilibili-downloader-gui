import type { Playlist } from '@/features/playlist'
import type { QueueTargetSettings } from '@/shared/queue'
import { renderWithProviders } from '@/test/test-utils'
import { platform } from '@tauri-apps/plugin-os'
import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import PlaylistBatchSettings, {
  sanitizeFolderName,
  shownOutputPath,
} from './PlaylistBatchSettings'

const defaults = (): QueueTargetSettings => ({
  videoQuality: null,
  audioQuality: null,
  subtitle: null,
  danmaku: null,
  outputDir: null,
  outputSubdir: '拾枝杂谈',
})

function renderSettings(
  value: QueueTargetSettings = defaults(),
  overrides: {
    fileCount?: number
    allSelected?: boolean
    kind?: Playlist['kind']
  } = {},
) {
  const onChange = vi.fn()
  const onSelectAll = vi.fn()
  const rendered = renderWithProviders(
    <PlaylistBatchSettings
      fileCount={overrides.fileCount ?? 12}
      allSelected={overrides.allSelected ?? false}
      onSelectAll={onSelectAll}
      kind={overrides.kind ?? 'season'}
      playlistTitle="拾枝杂谈"
      baseDir="D:/downloads"
      fallbackMode="off"
      fallbackDanmaku={false}
      hardDefaultLans={['zh-Hans', '*']}
      value={value}
      onChange={onChange}
    />,
  )
  return { onChange, onSelectAll, user: rendered.user }
}

describe('PlaylistBatchSettings', () => {
  it('shows the shared header with the selected count and select-all', () => {
    const { onSelectAll } = renderSettings(defaults(), { fileCount: 3 })
    expect(screen.getByText('search.batch_title')).toBeInTheDocument()
    expect(screen.getByTestId('playlist-batch-settings')).toHaveTextContent(
      'playlist.batch_applies',
    )
    fireEvent.click(screen.getByTestId('batch-select-all'))
    expect(onSelectAll).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('button', { name: 'video.select_all' }),
    ).toBeInTheDocument()
  })

  it('keeps the applies hint and select-all with zero files and no dock controls', () => {
    renderSettings(defaults(), { fileCount: 0 })
    expect(screen.getByTestId('playlist-batch-settings')).toHaveTextContent(
      'playlist.batch_applies',
    )
    expect(screen.getByTestId('batch-select-all')).toBeInTheDocument()
    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()
    expect(screen.queryByTestId('batch-queue-add')).not.toBeInTheDocument()
  })

  it('swaps the select-all label once everything is selected', () => {
    renderSettings(defaults(), { allSelected: true })
    expect(
      screen.queryByRole('button', { name: 'video.select_all' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'video.deselect_all' }),
    ).toBeInTheDocument()
  })

  it('hints the command modifier on macOS', () => {
    vi.mocked(platform).mockReturnValue('macos')
    try {
      renderSettings()
      expect(screen.getByTestId('batch-select-all')).toHaveTextContent('⌘')
    } finally {
      vi.mocked(platform).mockReturnValue('linux')
    }
  })

  it('explains that per-video settings come from the row action', async () => {
    const { user } = renderSettings()
    await user.click(screen.getByRole('button', { name: 'search.help_label' }))
    expect(
      await screen.findByText('playlist.help_override_body'),
    ).toBeInTheDocument()
    expect(screen.getByText('playlist.help_override_title')).toBeInTheDocument()
  })

  it('defaults to auto quality and the subfolder on', () => {
    renderSettings()
    expect(
      screen.getByRole('button', { name: 'video.quality_label' }),
    ).toHaveTextContent('search.quality_auto')
    expect(
      screen.getByRole('button', { name: 'video.audio_quality_label' }),
    ).toHaveTextContent('search.quality_auto')
    expect(screen.getByTestId('playlist-subfolder-toggle')).toHaveAttribute(
      'data-state',
      'checked',
    )
    expect(screen.getByTestId('playlist-output-hint')).toHaveTextContent(
      'playlist.output_folder_hint',
    )
    expect(screen.getByText('playlist.output_subfolder')).toBeInTheDocument()
  })

  it('toggles the subfolder and drops it from the shown path', () => {
    const { onChange } = renderSettings()
    fireEvent.click(screen.getByTestId('playlist-subfolder-toggle'))
    expect(onChange).toHaveBeenCalledWith({ outputSubdir: null })
    expect(
      screen.queryByText('search.output_dir_reset'),
    ).not.toBeInTheDocument()
  })

  it('shows the settings default for the danmaku target without a pick', () => {
    renderSettings()
    expect(screen.getByTestId('batch-danmaku-trigger')).toHaveAttribute(
      'data-value',
      'off',
    )
  })

  it('picks the batch danmaku target', async () => {
    const { onChange, user } = renderSettings()
    await user.click(screen.getByTestId('batch-danmaku-trigger'))
    await user.click(await screen.findByTestId('batch-danmaku-on'))
    expect(onChange).toHaveBeenCalledWith({ danmaku: true })
  })

  it('turns the subfolder back on with the playlist title', () => {
    const { onChange } = renderSettings({
      ...defaults(),
      outputSubdir: null,
    })
    expect(screen.getByTestId('playlist-subfolder-toggle')).toHaveAttribute(
      'data-state',
      'unchecked',
    )
    fireEvent.click(screen.getByTestId('playlist-subfolder-toggle'))
    expect(onChange).toHaveBeenCalledWith({ outputSubdir: '拾枝杂谈' })
  })

  it('maps quality picks to stored target ids and auto to null', async () => {
    const { onChange, user } = renderSettings()
    await user.click(
      screen.getByRole('button', { name: 'video.quality_label' }),
    )
    let menu = await screen.findByRole('menu')
    await user.click(within(menu).getByText('360p'))
    expect(onChange).toHaveBeenCalledWith({ videoQuality: '16' })

    await user.click(
      screen.getByRole('button', { name: 'video.quality_label' }),
    )
    menu = await screen.findByRole('menu')
    await user.click(within(menu).getByText('search.quality_auto'))
    expect(onChange).toHaveBeenCalledWith({ videoQuality: null })
  })

  it('shows the picked quality and the reset link for an output override', () => {
    const { onChange } = renderSettings({
      ...defaults(),
      videoQuality: '64',
      outputDir: 'E:/elsewhere',
    })
    expect(
      screen.getByRole('button', { name: 'video.quality_label' }),
    ).toHaveTextContent('720p')
    fireEvent.click(screen.getByText('search.output_dir_reset'))
    expect(onChange).toHaveBeenCalledWith({ outputDir: null })
  })

  it('uses the uploader folder label for uploads', () => {
    renderSettings(defaults(), { kind: 'space' })
    expect(
      screen.getByText('playlist.output_subfolder_space'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('playlist.output_subfolder'),
    ).not.toBeInTheDocument()
  })
})

describe('sanitizeFolderName', () => {
  it('replaces forbidden and control characters and collapses whitespace', () => {
    expect(sanitizeFolderName('a/b:c*d?e"f<g>h|i')).toBe('a-b-c-d-e-f-g-h-i')
    expect(sanitizeFolderName('a\tb\nc')).toBe('a-b-c')
    expect(sanitizeFolderName('a   b')).toBe('a b')
    expect(sanitizeFolderName('合集·拾枝杂谈')).toBe('合集·拾枝杂谈')
  })

  it('trims, strips trailing dots, and prefixes reserved device names', () => {
    expect(sanitizeFolderName('  name..  ')).toBe('name')
    expect(sanitizeFolderName(' lpt1. ')).toBe('_lpt1')
    expect(sanitizeFolderName('CON')).toBe('_CON')
    expect(sanitizeFolderName('CON.txt')).toBe('_CON.txt')
    expect(sanitizeFolderName('com1')).toBe('_com1')
    expect(sanitizeFolderName('COM10')).toBe('COM10')
    expect(sanitizeFolderName('console')).toBe('console')
  })

  it('falls back to _playlist and caps the length at 100', () => {
    expect(sanitizeFolderName('')).toBe('_playlist')
    expect(sanitizeFolderName('   ')).toBe('_playlist')
    expect(sanitizeFolderName('...')).toBe('_playlist')
    expect(sanitizeFolderName('あ'.repeat(120))).toHaveLength(100)
    expect(sanitizeFolderName(`${'a'.repeat(99)}.x`)).toBe('a'.repeat(99))
  })
})

describe('shownOutputPath', () => {
  it('appends the sanitized subfolder and keeps the base when disabled', () => {
    expect(shownOutputPath('D:/downloads', 'A/B')).toBe('D:/downloads/A-B')
    expect(shownOutputPath('D:\\downloads', 'A/B')).toBe('D:\\downloads\\A-B')
    expect(shownOutputPath('D:/downloads/', 'A/B')).toBe('D:/downloads/A-B')
    expect(shownOutputPath('D:/downloads', null)).toBe('D:/downloads')
  })
})
