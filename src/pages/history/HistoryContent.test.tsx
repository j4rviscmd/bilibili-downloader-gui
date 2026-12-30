/**
 * HistoryContent (history page) suite.
 *
 * Covers the page-level wiring that does not live in features/history/ui:
 * search box -> setSearch, and the export flow -> save dialog +
 * writeTextFile. useHistory and usePendingDownload are mocked at the hook
 * level (F3 covers the hooks themselves); all UI children are real.
 */

import { renderWithProviders } from '@/test/test-utils'
import { confirm, save } from '@tauri-apps/plugin-dialog'
import { writeTextFile } from '@tauri-apps/plugin-fs'
import { screen, waitFor } from '@testing-library/react'
import { Link, useLocation } from 'react-router'
import type { Mock } from 'vitest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const historyHook = vi.hoisted(() => ({
  state: {
    entries: [] as Array<{ id: string }>,
    loading: false,
    error: null,
    filters: { status: 'all' as const },
    searchQuery: '',
  },
  setSearch: vi.fn(),
  updateFilters: vi.fn(),
  remove: vi.fn(),
  clear: vi.fn(),
  refresh: vi.fn(),
  exportData: vi.fn().mockResolvedValue('[{"id":"1"}]'),
}))

vi.mock('@/features/history/hooks/useHistory', () => ({
  useHistory: () => ({ ...historyHook.state, ...historyHook }),
}))
vi.mock('@/shared/hooks/usePendingDownload', () => ({
  usePendingDownload: () => vi.fn(),
}))
vi.mock('@/features/video-search/ui/VideoPreviewDialog', () => ({
  VideoPreviewDialog: ({
    entry,
    onClose,
  }: {
    entry: { bvid: string; page?: number } | null
    onClose: () => void
  }) =>
    entry ? (
      <div data-testid="preview-dialog">
        {entry.bvid}|p{entry.page ?? 1}
        <button onClick={onClose}>close-preview</button>
      </div>
    ) : null,
}))
vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

import { store } from '@/app/store'
import { toast } from '@/shared/ui/toast'
import { resetQueue } from '@/test/test-utils'
import { HistoryContent } from './index'

// Minimal Virtuoso stand-in (same as FavoriteList.test.tsx): happy-dom
// cannot give Virtuoso a viewport, so rows render through itemContent.
vi.mock('react-virtuoso', () => ({
  Virtuoso: ({
    data,
    itemContent,
  }: {
    data: unknown[]
    itemContent: (index: number, item: unknown) => React.ReactNode
  }) => (
    <div>
      {data.map((item, i) => (
        <div key={i}>{itemContent(i, item)}</div>
      ))}
    </div>
  ),
}))

const mockSave = save as unknown as Mock
const mockWriteTextFile = writeTextFile as unknown as Mock
const mockConfirm = confirm as unknown as Mock
const toastSuccess = toast.success as unknown as Mock
const toastError = toast.error as unknown as Mock

function entry(
  id: string,
  title = id,
  url = `https://www.bilibili.com/video/${id}`,
  bvid = '',
) {
  return {
    id,
    title,
    url,
    bvid: bvid || undefined,
    status: 'completed',
    downloadedAt: '2026-01-01T00:00:00.000Z',
    thumbnailUrl: `https://img/${id.replace('h', '')}.jpg`,
  }
}

describe('HistoryContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetQueue()
    historyHook.state.entries = []
    historyHook.exportData.mockResolvedValue('[{"id":"1"}]')
    mockSave.mockResolvedValue(null)
    mockWriteTextFile.mockResolvedValue(undefined)
  })

  it('hides the toolbar actions and shows the batch bar while rows are selected', async () => {
    historyHook.state.entries = [entry('h1', 'First', '', 'BV1')]
    const { user } = renderWithProviders(<HistoryContent />)

    await user.click(screen.getAllByTestId('batch-select')[0]!)

    expect(screen.getByTestId('batch-queue-bar')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'history.exportTitle' }),
    ).not.toBeInTheDocument()
  })

  it('adds selected entries in list order with the page from the URL and clears the selection', async () => {
    historyHook.state.entries = [
      entry('h1', 'First', 'https://www.bilibili.com/video/BV1?p=2', 'BV1'),
      entry('h2', 'Second', 'https://www.bilibili.com/video/BV2', 'BV2'),
      entry('h3', 'Third', '', ''),
    ]
    const { user } = renderWithProviders(<HistoryContent />)
    expect(screen.getAllByTestId('batch-select')).toHaveLength(2)

    await user.click(screen.getAllByTestId('batch-select')[0]!)
    await user.click(screen.getAllByTestId('batch-select')[1]!)
    await user.click(screen.getByTestId('batch-queue-add'))

    const queue = store.getState().queue
    expect(queue.filter((i) => !i.parentId).map((i) => i.videoId)).toEqual([
      'BV1',
      'BV2',
    ])
    const parts = queue.filter((i) => i.parentId)
    expect(parts.map((i) => i.target)).toEqual([
      { videoId: 'BV1', page: 2, cid: null },
      { videoId: 'BV2', page: 1, cid: null },
    ])
    expect(parts.map((i) => i.title)).toEqual(['First', 'Second'])
    expect(parts.map((i) => i.thumbnailUrl)).toEqual([
      'https://img/1.jpg',
      'https://img/2.jpg',
    ])
    expect(toastSuccess).toHaveBeenCalledWith('batchQueue.added')
    expect(screen.queryByTestId('batch-queue-bar')).not.toBeInTheDocument()
    for (const box of screen.getAllByTestId('batch-select')) {
      expect(box).not.toBeChecked()
    }
  })

  it('opens and closes the preview dialog from a row thumbnail', async () => {
    historyHook.state.entries = [
      entry(
        'h1',
        'A video',
        'https://www.bilibili.com/video/BV1abc?p=2',
        'BV1abc',
      ),
    ]
    const { user } = renderWithProviders(<HistoryContent />)

    await user.click(screen.getByTestId('thumb-preview'))

    expect(screen.getByTestId('preview-dialog')).toHaveTextContent('BV1abc|p2')
    await user.click(screen.getByText('close-preview'))
    expect(screen.queryByTestId('preview-dialog')).toBeNull()
  })

  it('sets document.title', () => {
    renderWithProviders(<HistoryContent />)

    expect(document.title).toBe('history.title - app.title')
  })

  it('propagates search input to setSearch', async () => {
    const { user } = renderWithProviders(<HistoryContent />)

    await user.type(
      screen.getByPlaceholderText('history.searchPlaceholder'),
      'abc',
    )

    expect(historyHook.setSearch).toHaveBeenLastCalledWith('c')
  })

  it('exports via save dialog and writeTextFile, then toasts success', async () => {
    mockSave.mockResolvedValue('/out/history.json')
    const { user } = renderWithProviders(<HistoryContent />)

    // Open the export dialog, then submit with the default json format
    await user.click(
      screen.getByRole('button', { name: 'history.exportTitle' }),
    )
    await user.click(screen.getByRole('button', { name: 'actions.submit' }))

    await waitFor(() =>
      expect(mockSave).toHaveBeenCalledWith(
        expect.objectContaining({ defaultPath: 'history.json' }),
      ),
    )
    expect(mockWriteTextFile).toHaveBeenCalledWith(
      '/out/history.json',
      '[{"id":"1"}]',
    )
    expect(toastSuccess).toHaveBeenCalledWith('history.exportSuccess')
  })

  it('skips writing when the save dialog is cancelled', async () => {
    mockSave.mockResolvedValue(null)
    const { user } = renderWithProviders(<HistoryContent />)

    await user.click(
      screen.getByRole('button', { name: 'history.exportTitle' }),
    )
    await user.click(screen.getByRole('button', { name: 'actions.submit' }))

    await waitFor(() => expect(mockSave).toHaveBeenCalled())
    expect(mockWriteTextFile).not.toHaveBeenCalled()
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('toasts the raw message when the export throws an Error', async () => {
    mockSave.mockResolvedValue('/out/history.csv')
    historyHook.exportData.mockRejectedValue(new Error('disk full'))
    const { user } = renderWithProviders(<HistoryContent />)

    await user.click(
      screen.getByRole('button', { name: 'history.exportTitle' }),
    )
    await user.click(screen.getByRole('button', { name: 'actions.submit' }))

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('disk full'))
  })

  it('toasts the generic message when the export rejects without Error', async () => {
    mockSave.mockResolvedValue('/out/history.json')
    historyHook.exportData.mockRejectedValue('boom')
    const { user } = renderWithProviders(<HistoryContent />)

    await user.click(
      screen.getByRole('button', { name: 'history.exportTitle' }),
    )
    await user.click(screen.getByRole('button', { name: 'actions.submit' }))

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('history.exportFailed'),
    )
  })

  it('clears all entries only after the confirm dialog accepts', async () => {
    historyHook.state.entries = [{ id: '1' }]
    const { user } = renderWithProviders(<HistoryContent />)

    const clearButton = screen.getByRole('button', { name: 'history.clearAll' })
    expect(clearButton).toBeEnabled()

    mockConfirm.mockResolvedValueOnce(false)
    await user.click(clearButton)
    expect(historyHook.clear).not.toHaveBeenCalled()

    mockConfirm.mockResolvedValueOnce(true)
    await user.click(clearButton)
    expect(historyHook.clear).toHaveBeenCalledTimes(1)
  })

  it('disables clear-all while the history is empty', () => {
    renderWithProviders(<HistoryContent />)

    expect(
      screen.getByRole('button', { name: 'history.clearAll' }),
    ).toBeDisabled()
  })

  it('propagates filter changes to updateFilters', async () => {
    const { user } = renderWithProviders(<HistoryContent />)

    // HistoryFilters dropdown: trigger shows the active filter label
    await user.click(screen.getByRole('button', { name: 'history.filterAll' }))
    await user.click(
      screen.getByRole('menuitem', { name: 'history.filterFailed' }),
    )

    expect(historyHook.updateFilters).toHaveBeenCalledWith({
      status: 'failed',
    })
  })

  it('re-fetches history when the page becomes visible again (issue #560)', async () => {
    // Mini-reproduction of PersistentPageLayout: the page component stays
    // mounted and is merely hidden while another route is active. Entries
    // downloaded by a parallel app instance must be picked up when the user
    // returns to /history — via refresh(), without a remount.
    function Harness() {
      const { pathname } = useLocation()
      return (
        <>
          <div style={{ display: pathname === '/history' ? 'block' : 'none' }}>
            <HistoryContent />
          </div>
          {pathname === '/home' && <Link to="/history">back-to-history</Link>}
          {pathname === '/history' && <Link to="/home">go-home</Link>}
        </>
      )
    }

    const { user } = renderWithProviders(<Harness />, { route: '/home' })
    expect(historyHook.refresh).not.toHaveBeenCalled()

    // First arrival at /history: the page becomes visible → refresh (1).
    await user.click(screen.getByText('back-to-history'))
    await waitFor(() => expect(historyHook.refresh).toHaveBeenCalledTimes(1))

    // Leave and come back → refresh fires again (2), no remount involved.
    await user.click(screen.getByText('go-home'))
    await user.click(screen.getByText('back-to-history'))
    await waitFor(() => expect(historyHook.refresh).toHaveBeenCalledTimes(2))
  })
})
