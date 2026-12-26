import { emitTauriEvent } from '@/test/tauriEvents'
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useMenuSelectAll } from './useMenuSelectAll'

describe('useMenuSelectAll', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('dispatches Cmd+A when focus is not in an editable field', () => {
    renderHook(() => useMenuSelectAll())
    const onKeyDown = vi.fn()
    window.addEventListener('keydown', onKeyDown)

    emitTauriEvent('menu:select-all', undefined)

    expect(onKeyDown).toHaveBeenCalledTimes(1)
    const event = onKeyDown.mock.calls[0]![0] as KeyboardEvent
    expect(event.key).toBe('a')
    expect(event.metaKey).toBe(true)
    window.removeEventListener('keydown', onKeyDown)
  })

  it('selects the focused input text instead of toggling app selection', () => {
    renderHook(() => useMenuSelectAll())
    const input = document.createElement('input')
    input.value = 'hello'
    document.body.appendChild(input)
    input.focus()
    const onKeyDown = vi.fn()
    window.addEventListener('keydown', onKeyDown)

    emitTauriEvent('menu:select-all', undefined)

    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(5)
    expect(onKeyDown).not.toHaveBeenCalled()
    window.removeEventListener('keydown', onKeyDown)
  })

  it('ignores the menu event after unmount', () => {
    const { unmount } = renderHook(() => useMenuSelectAll())
    const onKeyDown = vi.fn()
    window.addEventListener('keydown', onKeyDown)

    unmount()
    emitTauriEvent('menu:select-all', undefined)

    expect(onKeyDown).not.toHaveBeenCalled()
    window.removeEventListener('keydown', onKeyDown)
  })
})
