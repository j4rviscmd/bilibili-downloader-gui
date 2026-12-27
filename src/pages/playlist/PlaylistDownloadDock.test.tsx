import { renderWithProviders } from '@/test/test-utils'
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import PlaylistDownloadDock from './PlaylistDownloadDock'

function renderDock(
  overrides: Partial<Parameters<typeof PlaylistDownloadDock>[0]> = {},
  route = '/playlist',
) {
  const onAdd = vi.fn()
  renderWithProviders(
    <PlaylistDownloadDock
      videoCount={2}
      fileCount={128}
      wholeVideos={false}
      onAdd={onAdd}
      {...overrides}
    />,
    { route },
  )
  return { onAdd }
}

describe('PlaylistDownloadDock', () => {
  it('counts videos and files and wires the add button', () => {
    const { onAdd } = renderDock()
    const bar = screen.getByTestId('batch-queue-bar')
    expect(bar).toHaveTextContent('playlist.selected_files')
    expect(bar).not.toHaveTextContent('_at_least')
    fireEvent.click(screen.getByTestId('batch-queue-add'))
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('marks the file count as a lower bound while a whole video is selected', () => {
    renderDock({ videoCount: 4, fileCount: 4, wholeVideos: true })
    expect(screen.getByTestId('batch-queue-bar')).toHaveTextContent(
      'playlist.selected_files_at_least',
    )
  })

  it('shows the hint and no add button without a selection', () => {
    renderDock({ videoCount: 0, fileCount: 0, wholeVideos: true })
    expect(screen.getByText('video.no_parts_selected')).toBeInTheDocument()
    expect(screen.queryByTestId('batch-queue-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()
  })

  it('shows the Ctrl+Enter hint under the label without polluting the name', () => {
    renderDock()
    const button = screen.getByTestId('batch-queue-add')
    expect(button).toHaveTextContent('Ctrl')
    expect(button).toHaveTextContent('Enter')
    expect(
      screen.getByRole('button', { name: 'batchQueue.add_to_queue' }),
    ).toBeEnabled()
  })

  it('adds with Ctrl+Enter on the playlist page', () => {
    const { onAdd } = renderDock()
    expect(fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })).toBe(
      false,
    )
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('ignores Ctrl+Enter while another page is active', () => {
    const { onAdd } = renderDock({}, '/search')
    expect(fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })).toBe(
      true,
    )
    expect(onAdd).not.toHaveBeenCalled()
  })

  it('ignores Ctrl+Enter without a selection', () => {
    const { onAdd } = renderDock({ videoCount: 0, fileCount: 0 })
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    expect(onAdd).not.toHaveBeenCalled()
  })
})
