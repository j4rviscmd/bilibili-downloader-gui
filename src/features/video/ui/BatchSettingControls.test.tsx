import { store } from '@/app/store'
import { setUser } from '@/features/user/userSlice'
import type { QueueTargetSettings } from '@/shared/queue'
import { renderWithProviders } from '@/test/test-utils'
import { fireEvent, screen, within } from '@testing-library/react'
import { act, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import {
  DanmakuTargetSelect,
  OutputDirPicker,
  SubtitleTargetSelect,
  VideoQualityTargetSelect,
} from './BatchSettingControls'

function loginAs(vipStatus = false) {
  act(() => {
    store.dispatch(
      setUser({
        code: 0,
        message: '',
        ttl: 0,
        data: {
          uname: 'u',
          isLogin: true,
          vipStatus,
          wbiImg: { imgUrl: '', subUrl: '' },
        },
        hasCookie: true,
      }),
    )
  })
}

function menuItem(menu: HTMLElement, text: string) {
  return within(menu).getAllByText(text)[0]!.closest('[role=menuitem]')!
}

describe('BatchSettingControls', () => {
  it('VideoQualityTargetSelect disables VIP tiers without VIP', async () => {
    loginAs(false)
    const onSelect = vi.fn()
    const { user } = renderWithProviders(
      <VideoQualityTargetSelect value={null} onSelect={onSelect} />,
    )

    const trigger = screen.getByRole('button', { name: 'video.quality_label' })
    expect(trigger).toHaveTextContent('search.quality_auto')
    await user.click(trigger)
    const menu = await screen.findByRole('menu')
    expect(menuItem(menu, '8K')).toHaveAttribute('aria-disabled', 'true')
    expect(menuItem(menu, '360p')).not.toHaveAttribute('aria-disabled')
    await user.click(within(menu).getByText('360p'))
    expect(onSelect).toHaveBeenCalledWith(16)
  })

  it('DanmakuTargetSelect picks the batch danmaku target', async () => {
    const onChange = vi.fn()
    const { user } = renderWithProviders(
      <DanmakuTargetSelect value={null} fallback={false} onChange={onChange} />,
    )

    const trigger = screen.getByRole('button', { name: 'video.danmaku' })
    expect(trigger).toHaveAttribute('data-value', 'off')
    expect(trigger).toHaveTextContent('video.danmaku_batch_off')
    await user.click(trigger)
    const menu = await screen.findByRole('menu')
    await user.click(menuItem(menu, 'video.danmaku_batch_on'))
    expect(onChange).toHaveBeenCalledWith(true)

    await user.click(trigger)
    const menu2 = await screen.findByRole('menu')
    await user.click(menuItem(menu2, 'video.danmaku_batch_off'))
    expect(onChange).toHaveBeenCalledWith(false)
  })

  it('DanmakuTargetSelect ignores Ctrl+Enter so the download shortcut wins', async () => {
    renderWithProviders(
      <DanmakuTargetSelect value={null} fallback={false} onChange={vi.fn()} />,
    )
    const trigger = screen.getByTestId('batch-danmaku-trigger')

    fireEvent.keyDown(trigger, { key: 'Enter', ctrlKey: true })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(trigger).toHaveAttribute('data-state', 'closed')

    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(await screen.findByRole('menu')).toBeInTheDocument()
  })

  it('DanmakuTargetSelect mirrors the settings default without a pick', () => {
    const onChange = vi.fn()
    const { rerender } = renderWithProviders(
      <DanmakuTargetSelect value={null} fallback onChange={onChange} />,
    )
    const trigger = screen.getByTestId('batch-danmaku-trigger')
    expect(trigger).toHaveAttribute('data-value', 'on')
    expect(trigger).toHaveTextContent('video.danmaku_batch_on')
    expect(screen.queryByTestId('batch-danmaku-default')).toBeNull()

    rerender(<DanmakuTargetSelect value={false} fallback onChange={onChange} />)
    expect(screen.getByTestId('batch-danmaku-trigger')).toHaveAttribute(
      'data-value',
      'off',
    )
  })

  it('VideoQualityTargetSelect opens VIP tiers for VIP accounts', async () => {
    loginAs(true)
    const { user } = renderWithProviders(
      <VideoQualityTargetSelect value="120" onSelect={vi.fn()} />,
    )

    const trigger = screen.getByRole('button', { name: 'video.quality_label' })
    expect(trigger).toHaveTextContent('4K')
    await user.click(trigger)
    expect(menuItem(await screen.findByRole('menu'), '8K')).not.toHaveAttribute(
      'aria-disabled',
    )
  })

  it('SubtitleTargetSelect reports mode and language picks', async () => {
    const onChange = vi.fn()
    function Controlled({ value }: { value: QueueTargetSettings['subtitle'] }) {
      const [picked, setPicked] = useState(value)
      return (
        <SubtitleTargetSelect
          value={picked}
          fallbackMode="hard"
          hardDefaultLans={['ja']}
          onChange={(next) => {
            onChange(next)
            setPicked(next)
          }}
        />
      )
    }
    const { user } = renderWithProviders(<Controlled value={null} />)
    const trigger = screen.getByTestId('batch-subtitle-trigger')
    const openMenu = async () => {
      if (screen.queryByRole('menu')) return
      await user.click(trigger)
      await screen.findByRole('menu')
    }

    expect(trigger).toHaveTextContent('video.subtitle_hard')
    expect(trigger).toHaveTextContent('日本語')
    await openMenu()
    await user.click(
      within(screen.getByRole('menu')).getByText('video.subtitle_soft'),
    )
    expect(onChange).toHaveBeenCalledWith({ mode: 'soft', selectedLans: ['*'] })
    await openMenu()
    await user.click(within(screen.getByRole('menu')).getByText('English'))
    expect(onChange).toHaveBeenCalledWith({
      mode: 'soft',
      selectedLans: ['en'],
    })
  })

  it('OutputDirPicker shows the reset link only with an override', () => {
    const onPick = vi.fn().mockResolvedValue(undefined)
    const { unmount } = renderWithProviders(
      <OutputDirPicker value="D:/out" onPick={onPick} />,
    )
    expect(
      screen.queryByText('search.output_dir_reset'),
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('D:/out'))
    expect(onPick).toHaveBeenCalledTimes(1)
    unmount()

    const onReset = vi.fn()
    renderWithProviders(
      <OutputDirPicker value="D:/out" onPick={onPick} onReset={onReset} />,
    )
    fireEvent.click(screen.getByText('search.output_dir_reset'))
    expect(onReset).toHaveBeenCalledTimes(1)
  })
})
