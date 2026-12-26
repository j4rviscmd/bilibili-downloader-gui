import { store } from '@/app/store'
import { renderWithProviders, resetQueue } from '@/test/test-utils'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BATCH_CONFIRM_OVER, useAddBatchToQueue } from './useAddBatchToQueue'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

import { toast } from '@/shared/ui/toast'

const item = (i: number) => ({
  videoId: `BV${i}`,
  page: 1,
  cid: i,
  title: `Title ${i}`,
  thumbnailUrl: null,
})

const items = [item(1), item(2)]
const many = Array.from({ length: BATCH_CONFIRM_OVER }, (_, i) => item(100 + i))
const few = many.slice(0, BATCH_CONFIRM_OVER - 1)

const parentsOf = () =>
  store.getState().queue.filter((i) => i.kind === 'parent')

function Probe({ onResult }: { onResult: (added: boolean) => void }) {
  const { add, confirmDialog } = useAddBatchToQueue()
  return (
    <>
      <button onClick={() => void add(items).then(onResult)}>add-two</button>
      <button onClick={() => void add(few).then(onResult)}>add-few</button>
      <button onClick={() => void add(many).then(onResult)}>add-many</button>
      {confirmDialog}
    </>
  )
}

describe('useAddBatchToQueue', () => {
  afterEach(() => {
    resetQueue()
    vi.clearAllMocks()
  })

  it('adds a small batch right away and resolves true', async () => {
    const onResult = vi.fn()
    const { user } = renderWithProviders(<Probe onResult={onResult} />)

    await user.click(screen.getByText('add-two'))

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true))
    expect(parentsOf()).toHaveLength(2)
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith('batchQueue.added')
    expect(screen.queryByTestId('batch-queue-confirm')).not.toBeInTheDocument()
  })

  it('asks for confirmation before a large batch and keeps the queue untouched on cancel', async () => {
    const onResult = vi.fn()
    const { user } = renderWithProviders(<Probe onResult={onResult} />)

    await user.click(screen.getByText('add-many'))

    const dialog = await screen.findByTestId('batch-queue-confirm')
    expect(dialog).toHaveTextContent('batchQueue.confirm_title')
    expect(dialog).toHaveTextContent('batchQueue.confirm_body')
    expect(parentsOf()).toHaveLength(0)
    expect(onResult).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'actions.cancel' }))

    await waitFor(() =>
      expect(
        screen.queryByTestId('batch-queue-confirm'),
      ).not.toBeInTheDocument(),
    )
    expect(onResult).toHaveBeenLastCalledWith(false)
    expect(parentsOf()).toHaveLength(0)
    expect(screen.getByText('add-many')).toHaveFocus()
  })

  it('adds the large batch after confirmation and resolves true', async () => {
    const onResult = vi.fn()
    const { user } = renderWithProviders(<Probe onResult={onResult} />)

    await user.click(screen.getByText('add-many'))
    await user.click(
      await screen.findByRole('button', { name: 'batchQueue.confirm_add' }),
    )

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true))
    expect(parentsOf()).toHaveLength(BATCH_CONFIRM_OVER)
    expect(toast.success).toHaveBeenCalledWith('batchQueue.added')
    expect(screen.queryByTestId('batch-queue-confirm')).not.toBeInTheDocument()
  })

  it('adds a batch just under the threshold without asking', async () => {
    const onResult = vi.fn()
    const { user } = renderWithProviders(<Probe onResult={onResult} />)

    await user.click(screen.getByText('add-few'))

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true))
    expect(parentsOf()).toHaveLength(BATCH_CONFIRM_OVER - 1)
    expect(screen.queryByTestId('batch-queue-confirm')).not.toBeInTheDocument()
  })
})
