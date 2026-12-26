import { renderWithProviders } from '@/test/test-utils'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { BatchQueueBar } from './BatchQueueBar'

function renderBar(
  overrides: Partial<Parameters<typeof BatchQueueBar>[0]> = {},
) {
  const onToggleAll = vi.fn()
  const onClear = vi.fn()
  const onAdd = vi.fn()
  const utils = renderWithProviders(
    <BatchQueueBar
      count={2}
      allSelected={false}
      onToggleAll={onToggleAll}
      onClear={onClear}
      onAdd={onAdd}
      {...overrides}
    />,
  )
  return { ...utils, onToggleAll, onClear, onAdd }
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
      'batchQueue.add_to_queue',
    )
    expect(screen.getByTestId('batch-queue-clear')).toHaveAttribute(
      'aria-label',
      'batchQueue.clear_selection',
    )
  })

  it('labels the toggle button deselect-all when everything is selected', () => {
    renderBar({ allSelected: true })

    expect(screen.getByTestId('batch-select-all')).toHaveTextContent(
      'batchQueue.deselect_all',
    )
  })

  it('invokes each callback once on click', async () => {
    const { user, onToggleAll, onClear, onAdd } = renderBar()

    await user.click(screen.getByTestId('batch-select-all'))
    await user.click(screen.getByTestId('batch-queue-clear'))
    await user.click(screen.getByTestId('batch-queue-add'))

    expect(onToggleAll).toHaveBeenCalledTimes(1)
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(onAdd).toHaveBeenCalledTimes(1)
  })
})
