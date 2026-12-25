import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDelogoShortcuts } from './useDelogoShortcuts'

const onUndo = vi.fn()
const onRedo = vi.fn()

function press(
  target: EventTarget,
  init: KeyboardEventInit & { key: string },
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

describe('useDelogoShortcuts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('Ctrl+Z calls onUndo and prevents the default', () => {
    renderHook(() => useDelogoShortcuts({ isActive: true, onUndo, onRedo }))

    const event = press(window, { key: 'z', ctrlKey: true })

    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })

  it('Ctrl+Y and Ctrl+Shift+Z call onRedo', () => {
    renderHook(() => useDelogoShortcuts({ isActive: true, onUndo, onRedo }))

    press(window, { key: 'y', ctrlKey: true })
    press(window, { key: 'Z', ctrlKey: true, shiftKey: true })

    expect(onRedo).toHaveBeenCalledTimes(2)
    expect(onUndo).not.toHaveBeenCalled()
  })

  it('Meta+Z also undoes (macOS Cmd)', () => {
    renderHook(() => useDelogoShortcuts({ isActive: true, onUndo, onRedo }))

    press(window, { key: 'z', metaKey: true })

    expect(onUndo).toHaveBeenCalledTimes(1)
  })

  it('inactive pages ignore the shortcut', () => {
    renderHook(() => useDelogoShortcuts({ isActive: false, onUndo, onRedo }))

    press(window, { key: 'z', ctrlKey: true })
    press(window, { key: 'y', ctrlKey: true })

    expect(onUndo).not.toHaveBeenCalled()
    expect(onRedo).not.toHaveBeenCalled()
  })

  it('keys without a modifier are ignored', () => {
    renderHook(() => useDelogoShortcuts({ isActive: true, onUndo, onRedo }))

    press(window, { key: 'z' })
    press(window, { key: 'a', ctrlKey: true })

    expect(onUndo).not.toHaveBeenCalled()
    expect(onRedo).not.toHaveBeenCalled()
  })

  it('works while a text input is focused', () => {
    renderHook(() => useDelogoShortcuts({ isActive: true, onUndo, onRedo }))
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()

    press(input, { key: 'z', ctrlKey: true })

    expect(onUndo).toHaveBeenCalledTimes(1)
    input.remove()
  })

  it('stops listening once the page becomes inactive', () => {
    const { rerender } = renderHook(
      ({ isActive }: { isActive: boolean }) =>
        useDelogoShortcuts({ isActive, onUndo, onRedo }),
      { initialProps: { isActive: true } },
    )

    rerender({ isActive: false })
    press(window, { key: 'z', ctrlKey: true })

    expect(onUndo).not.toHaveBeenCalled()
  })
})
