/**
 * toast + Toaster suite.
 *
 * Drives the real react-toastify container: the toast wrapper's option
 * translation (duration/id) is asserted via spies on the react-toastify
 * `toast` object, and ToastBody (title/description/action/Copy) is asserted
 * through the rendered DOM inside <Toaster />.
 */

import { renderWithProviders } from '@/test/test-utils'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { toast as baseToast } from 'react-toastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { toast } from './toast'
import { Toaster as ToasterFromToaster } from './toaster'

const successSpy = vi.spyOn(baseToast, 'success')
const errorSpy = vi.spyOn(baseToast, 'error')
const infoSpy = vi.spyOn(baseToast, 'info')
const dismissSpy = vi.spyOn(baseToast, 'dismiss')

beforeEach(() => {
  successSpy.mockClear()
  errorSpy.mockClear()
  dismissSpy.mockClear()
})

afterEach(() => {
  baseToast.dismiss()
})

describe('toast wrapper option translation', () => {
  it('forwards success to react-toastify with autoClose and toastId', () => {
    toast.success('Saved', { duration: 5000, id: 'save-1' })

    expect(successSpy).toHaveBeenCalledTimes(1)
    const options = successSpy.mock.calls[0]![1]
    expect(options).toMatchObject({ autoClose: 5000, toastId: 'save-1' })
  })

  it('maps duration: false to autoClose: false (sticky toast)', () => {
    toast.error('Failed', { duration: false })

    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(errorSpy.mock.calls[0]![1]).toMatchObject({ autoClose: false })
  })

  it('defaults autoClose to 5000ms when no duration is given', () => {
    // Why: react-toastify v11 dropped its documented 5000ms default, so
    // an omitted duration used to leave toasts sticky forever.
    toast.info('Hello')

    expect(infoSpy).toHaveBeenCalledTimes(1)
    expect(infoSpy.mock.calls[0]![1]).toMatchObject({ autoClose: 5000 })
  })

  it('dismiss proxies to react-toastify dismiss', () => {
    toast.dismiss('abc')

    expect(dismissSpy).toHaveBeenCalledWith('abc')
  })
})

describe('Toaster + ToastBody rendering', () => {
  it('renders the toast body with title, description and Copy button', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.error('Download failed', { description: 'ERR::NETWORK::boom' })

    expect(await screen.findByText('Download failed')).toBeInTheDocument()
    expect(screen.getByText('ERR::NETWORK::boom')).toBeInTheDocument()
    // Copy button is labeled through i18n (identity t -> key).
    expect(
      screen.getByRole('button', { name: 'common.copy' }),
    ).toBeInTheDocument()
  })

  it('hides the Copy button when nothing is copyable', async () => {
    renderWithProviders(<ToasterFromToaster />)

    // A ReactNode title without a string description yields no copy text.
    toast.info(<em>rich title</em>)

    expect(await screen.findByText('rich title')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'common.copy' })).toBeNull()
  })

  it('omits empty descriptions', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.warning('Warned', { description: '' })

    expect(await screen.findByText('Warned')).toBeInTheDocument()
    // The empty description renders no element of its own.
    expect(document.querySelectorAll('.text-xs.opacity-80')).toHaveLength(0)
  })

  it('copies title + description to the clipboard from the Copy button', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.success('Copied title', { description: 'detail line' })
    const copy = await screen.findByRole('button', { name: 'common.copy' })

    // fireEvent instead of userEvent: user-event's setup() swaps in its own
    // navigator.clipboard stub. happy-dom's real clipboard stores the text,
    // so assert through readText.
    fireEvent.click(copy)

    // buildCopyText joins title and description with a newline.
    await expect(navigator.clipboard.readText()).resolves.toBe(
      'Copied title\ndetail line',
    )
  })

  it('renders and invokes the action button', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    renderWithProviders(<ToasterFromToaster />)

    toast.success('Converted', {
      action: { label: 'Open folder', onClick },
    })

    await user.click(await screen.findByRole('button', { name: 'Open folder' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('dismisses a sticky toast by id', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.error('Sticky', { duration: false, id: 'sticky-1' })
    expect(await screen.findByText('Sticky')).toBeInTheDocument()
    expect(baseToast.isActive('sticky-1')).toBe(true)

    toast.dismiss('sticky-1')

    // happy-dom never fires the CSS exit transition, so assert through
    // react-toastify's own active registry instead of DOM removal.
    await waitFor(() => expect(baseToast.isActive('sticky-1')).toBe(false))
  })
})

describe('toast wrapper same-id replacement', () => {
  // Why: react-toastify keeps a closing toast in the DOM with
  // data-in="false" until its exit animation ends; count only
  // data-in="true" to assert on what is actually shown.
  const shownToasts = () =>
    document.querySelectorAll('.Toastify__toast[data-in="true"]')

  it('updates a shown toast in place when called again with the same id', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.info('Font size: 15px', { id: 'font-size', duration: 1500 })
    expect(await screen.findByText('Font size: 15px')).toBeInTheDocument()

    toast.info('Font size: 16px', { id: 'font-size', duration: 1500 })

    expect(await screen.findByText('Font size: 16px')).toBeInTheDocument()
    expect(screen.queryByText('Font size: 15px')).toBeNull()
    expect(document.querySelectorAll('.Toastify__toast')).toHaveLength(1)
  })

  it('shows a new toast under the same id once the previous one was dismissed', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.info('Font size: 15px', { id: 'font-size-closed', duration: 1500 })
    expect(await screen.findByText('Font size: 15px')).toBeInTheDocument()
    toast.dismiss('font-size-closed')
    // Why: isActive flips false at dismissal while the toast stays
    // registered until its exit animation ends — dismissing before
    // re-showing reproduces the window where a naive same-id re-show
    // was silently dropped (the bug this suite pins).
    await waitFor(() =>
      expect(baseToast.isActive('font-size-closed')).toBe(false),
    )

    toast.info('Font size: 16px', { id: 'font-size-closed', duration: 1500 })

    expect(await screen.findByText('Font size: 16px')).toBeInTheDocument()
    expect(shownToasts()).toHaveLength(1)

    toast.dismiss('font-size-closed')
    await waitFor(() => expect(shownToasts()).toHaveLength(0))
  })

  it('updates the re-shown toast in place on the next same-id call', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.info('Font size: 15px', { id: 'font-size-reshown', duration: 1500 })
    expect(await screen.findByText('Font size: 15px')).toBeInTheDocument()
    toast.dismiss('font-size-reshown')
    await waitFor(() =>
      expect(baseToast.isActive('font-size-reshown')).toBe(false),
    )
    toast.info('Font size: 16px', { id: 'font-size-reshown', duration: 1500 })
    expect(await screen.findByText('Font size: 16px')).toBeInTheDocument()

    toast.info('Font size: 17px', { id: 'font-size-reshown', duration: 1500 })

    expect(await screen.findByText('Font size: 17px')).toBeInTheDocument()
    expect(screen.queryByText('Font size: 16px')).toBeNull()
    expect(shownToasts()).toHaveLength(1)
  })
})

describe('Toaster theme mapping', () => {
  // react-toastify v11 carries the theme as a per-toast CSS class, so the
  // mapping is asserted on a rendered toast rather than the section root.
  it('maps richColors to the colored theme', async () => {
    renderWithProviders(<ToasterFromToaster richColors />)

    toast.info('Colored')

    const el = await screen.findByText('Colored')
    expect(el.closest('.Toastify__toast')).toHaveClass(
      'Toastify__toast-theme--colored',
    )
  })

  it('applies the requested theme when richColors is off', async () => {
    renderWithProviders(<ToasterFromToaster theme="dark" />)

    toast.info('Dark')

    const el = await screen.findByText('Dark')
    expect(el.closest('.Toastify__toast')).toHaveClass(
      'Toastify__toast-theme--dark',
    )
  })

  it('falls back to the light theme by default', async () => {
    renderWithProviders(<ToasterFromToaster />)

    toast.info('Light')

    const el = await screen.findByText('Light')
    expect(el.closest('.Toastify__toast')).toHaveClass(
      'Toastify__toast-theme--light',
    )
  })
})

describe('Toaster position', () => {
  it('renders toasts at the given position', async () => {
    renderWithProviders(<ToasterFromToaster position="top-left" />)

    toast.info('Top left')

    const el = await screen.findByText('Top left')
    expect(el.closest('.Toastify__toast-container--top-left')).not.toBeNull()
    expect(
      document.querySelector('.Toastify__toast-container--bottom-right'),
    ).toBeNull()
  })

  // Why: react-toastify v11 keeps toasts already visible at their original
  // position while the `position` prop changes; only toasts shown after the
  // change appear at the new position — this pins that library behavior.
  it('keeps shown toasts at their position when the position prop changes', async () => {
    const { rerender } = render(<ToasterFromToaster />)

    toast.info('First')
    const first = await screen.findByText('First')

    rerender(<ToasterFromToaster position="top-left" />)
    toast.info('Second')

    const second = await screen.findByText('Second')
    expect(first).toBeInTheDocument()
    expect(
      first.closest('.Toastify__toast-container--bottom-right'),
    ).not.toBeNull()
    expect(
      second.closest('.Toastify__toast-container--top-left'),
    ).not.toBeNull()
  })
})
