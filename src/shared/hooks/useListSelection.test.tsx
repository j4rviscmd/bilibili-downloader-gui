import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useListSelection } from './useListSelection'

describe('useListSelection', () => {
  it('toggles a key and reports selectedKeys in the given order', () => {
    const keys = ['a', 'b', 'c', 'd']
    const { result } = renderHook(() => useListSelection(keys))

    expect(result.current.selectedKeys).toEqual([])
    act(() => result.current.toggle('c'))
    act(() => result.current.toggle('a'))
    expect(result.current.selectedKeys).toEqual(['a', 'c'])
    expect(result.current.isSelected('a')).toBe(true)
    expect(result.current.isSelected('b')).toBe(false)
    act(() => result.current.toggle('c'))
    expect(result.current.selectedKeys).toEqual(['a'])
  })

  it('toggleAll selects every key and toggles back to empty', () => {
    const { result } = renderHook(() => useListSelection(['a', 'b']))

    expect(result.current.allSelected).toBe(false)
    act(() => result.current.toggleAll())
    expect(result.current.allSelected).toBe(true)
    expect(result.current.selectedKeys).toEqual(['a', 'b'])
    act(() => result.current.toggleAll())
    expect(result.current.allSelected).toBe(false)
    expect(result.current.selectedKeys).toEqual([])
  })

  it('drops keys no longer present in the list', () => {
    const { result, rerender } = renderHook(
      ({ keys }: { keys: string[] }) => useListSelection(keys),
      { initialProps: { keys: ['a', 'b'] } },
    )

    act(() => result.current.toggle('b'))
    expect(result.current.selectedKeys).toEqual(['b'])
    rerender({ keys: ['a'] })
    expect(result.current.selectedKeys).toEqual([])
    expect(result.current.isSelected('b')).toBe(false)
    rerender({ keys: ['a', 'b'] })
    expect(result.current.selectedKeys).toEqual([])
  })

  it('toggles every key on Ctrl+A and Cmd+A', () => {
    const { result } = renderHook(() => useListSelection(['a', 'b']))

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }),
      )
    })
    expect(result.current.selectedKeys).toEqual(['a', 'b'])

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', metaKey: true }),
      )
    })
    expect(result.current.selectedKeys).toEqual([])
  })

  it('leaves Ctrl+A inside a text field to the browser', () => {
    const { result } = renderHook(() => useListSelection(['a', 'b']))
    const input = document.createElement('input')
    document.body.appendChild(input)
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'a',
          ctrlKey: true,
          bubbles: true,
        }),
      )
    })
    input.remove()
    expect(result.current.selectedKeys).toEqual([])
  })

  it('leaves Ctrl+A to native select-all while text is selected', () => {
    const { result } = renderHook(() => useListSelection(['a', 'b']))
    const target = document.createElement('div')
    target.textContent = 'selectable error text'
    document.body.appendChild(target)
    const selection = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(target)
    selection?.removeAllRanges()
    selection?.addRange(range)

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }),
      )
    })
    expect(result.current.selectedKeys).toEqual([])

    selection?.removeAllRanges()
    target.remove()
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }),
      )
    })
    expect(result.current.selectedKeys).toEqual(['a', 'b'])
  })

  it('ignores Ctrl+A while inactive', () => {
    const { result } = renderHook(() => useListSelection(['a', 'b'], false))

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', ctrlKey: true }),
      )
    })
    expect(result.current.selectedKeys).toEqual([])
  })

  it('clear empties the selection', () => {
    const { result } = renderHook(() => useListSelection(['a']))

    act(() => result.current.toggle('a'))
    expect(result.current.isSelected('a')).toBe(true)
    act(() => result.current.clear())
    expect(result.current.selectedKeys).toEqual([])
    expect(result.current.isSelected('a')).toBe(false)
  })
})
