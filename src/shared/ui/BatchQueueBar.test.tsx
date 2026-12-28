import { renderWithProviders } from '@/test/test-utils'
import { platform } from '@tauri-apps/plugin-os'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { BatchQueueBar } from './BatchQueueBar'

function renderBar(
  overrides: Partial<Parameters<typeof BatchQueueBar>[0]> = {},
) {
  const onToggleAll = vi.fn()
  const onAdd = vi.fn()
  const utils = renderWithProviders(
    <BatchQueueBar
      count={2}
      allSelected={false}
      onToggleAll={onToggleAll}
      onAdd={onAdd}
      {...overrides}
    />,
  )
  return { ...utils, onToggleAll, onAdd }
}

describe('BatchQueueBar', () => {
  it('renders the selected count and the select-all label', () => {
    renderBar()

    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()
    expect(screen.getByText('batchQueue.selected_count')).toBeInTheDocument()
    expect(screen.getByTestId('batch-select-all')).toHaveTextContent(
      'batchQueue.select_all',
    )
    expect(screen.getByTestId('batch-select-all')).toHaveTextContent('Ctrl')
    expect(screen.getByTestId('batch-select-all')).toHaveTextContent('A')
    expect(screen.getByTestId('batch-queue-add')).toHaveTextContent(
      'actions.download',
    )
  })

  it('shows ⌘ for the select-all hint on macOS', () => {
    vi.mocked(platform).mockReturnValue('macos')
    try {
      renderBar()
      expect(screen.getByTestId('batch-select-all')).toHaveTextContent('⌘')
    } finally {
      vi.mocked(platform).mockReturnValue('linux')
    }
  })

  it('labels the toggle button deselect-all when everything is selected', () => {
    renderBar({ allSelected: true })

    expect(screen.getByTestId('batch-select-all')).toHaveTextContent(
      'batchQueue.deselect_all',
    )
  })

  it('invokes each callback once on click', async () => {
    const { user, onToggleAll, onAdd } = renderBar()

    await user.click(screen.getByTestId('batch-select-all'))
    await user.click(screen.getByTestId('batch-queue-add'))

    expect(onToggleAll).toHaveBeenCalledTimes(1)
    expect(onAdd).toHaveBeenCalledTimes(1)
  })
})

describe('BatchQueueBar remove action', () => {
  it('is absent without onRemove', () => {
    renderBar()
    expect(screen.queryByTestId('batch-remove-favorites')).toBeNull()
  })

  it('renders a destructive remove button that calls onRemove', async () => {
    const onRemove = vi.fn()
    const { user } = renderBar({ onRemove })

    const button = screen.getByTestId('batch-remove-favorites')
    expect(button).toHaveTextContent('favorite.removeFromFolder')
    await user.click(button)
    expect(onRemove).toHaveBeenCalledTimes(1)
  })
})
