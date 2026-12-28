import { store } from '@/app/store'
import type { FontFamily } from '@/features/settings/lib/fonts'
import { setSettings } from '@/features/settings/settingsSlice'
import { toast } from '@/shared/ui/toast'
import { renderHookWithStore } from '@/test/test-utils'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useFontFamilyEffect } from './useFontFamilyEffect'

vi.mock('@/shared/ui/toast', () => ({
  toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}))

const link = () => document.getElementById('app-font')
const pick = () =>
  document.documentElement.style.getPropertyValue('--app-font-pick')

describe('useFontFamilyEffect', () => {
  beforeEach(() => {
    document.documentElement.style.removeProperty('--app-font-pick')
    link()?.remove()
    vi.clearAllMocks()
  })

  it('applies nothing while fontFamily is unset', () => {
    store.dispatch(setSettings({ fontFamily: undefined }))

    renderHookWithStore(() => useFontFamilyEffect())

    expect(pick()).toBe('')
    expect(link()).toBeNull()
  })

  it('applies the chosen family without waiting for its stylesheet and never toasts', () => {
    store.dispatch(setSettings({ fontFamily: 'm-plus-1' }))

    renderHookWithStore(() => useFontFamilyEffect())

    expect(pick()).toBe(`'M PLUS 1', var(--app-font)`)
    expect(link()?.getAttribute('href')).toContain('family=M+PLUS+1')
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('swaps the stylesheet when the store value changes afterwards', () => {
    store.dispatch(setSettings({ fontFamily: 'm-plus-1' }))
    renderHookWithStore(() => useFontFamilyEffect())
    expect(link()?.getAttribute('href')).toContain('family=M+PLUS+1')

    act(() => {
      store.dispatch(setSettings({ fontFamily: 'klee-one' }))
    })

    expect(link()?.getAttribute('href')).toContain('family=Klee+One')
  })

  it('falls back to the default for an unknown value', () => {
    store.dispatch(setSettings({ fontFamily: 'nope' as unknown as FontFamily }))

    renderHookWithStore(() => useFontFamilyEffect())

    expect(link()).toBeNull()
    expect(pick()).toBe('')
  })
})
