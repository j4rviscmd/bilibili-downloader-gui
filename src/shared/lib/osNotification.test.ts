import { logger } from '@/shared/lib/logger'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification'
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { notifyInBackground } from './osNotification'

vi.mock('@/shared/lib/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
    trace: vi.fn(),
  },
}))

const mockIsPermissionGranted = vi.mocked(isPermissionGranted)
const mockRequestPermission = vi.mocked(requestPermission)
const mockSendNotification = vi.mocked(sendNotification)
const mockLoggerError = vi.mocked(logger.error)
const mockIsFocused = getCurrentWindow().isFocused as unknown as Mock

describe('notifyInBackground', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIsPermissionGranted.mockResolvedValue(true)
    mockRequestPermission.mockResolvedValue('granted')
    mockIsFocused.mockResolvedValue(false)
  })

  it('does nothing when focused even if enabled', async () => {
    mockIsFocused.mockResolvedValue(true)
    await notifyInBackground(true, 'Title', 'Body')
    expect(mockIsPermissionGranted).not.toHaveBeenCalled()
    expect(mockSendNotification).not.toHaveBeenCalled()
  })

  it('does nothing when disabled even if unfocused', async () => {
    await notifyInBackground(false, 'Title', 'Body')
    expect(mockIsPermissionGranted).not.toHaveBeenCalled()
    expect(mockSendNotification).not.toHaveBeenCalled()
  })

  it('sends title and body when unfocused and permission is granted', async () => {
    await notifyInBackground(true, 'Title', 'Body')
    expect(mockRequestPermission).not.toHaveBeenCalled()
    expect(mockSendNotification).toHaveBeenCalledWith({
      title: 'Title',
      body: 'Body',
    })
  })

  it('requests permission when not granted and sends if granted', async () => {
    mockIsPermissionGranted.mockResolvedValue(false)
    mockRequestPermission.mockResolvedValue('granted')
    await notifyInBackground(true, 'Title')
    expect(mockRequestPermission).toHaveBeenCalled()
    expect(mockSendNotification).toHaveBeenCalledWith({
      title: 'Title',
      body: undefined,
    })
  })

  it('does not send when permission is denied', async () => {
    mockIsPermissionGranted.mockResolvedValue(false)
    mockRequestPermission.mockResolvedValue('denied')
    await notifyInBackground(true, 'Title', 'Body')
    expect(mockSendNotification).not.toHaveBeenCalled()
  })

  it('logs send failures and does not reject', async () => {
    mockSendNotification.mockImplementationOnce(() => {
      throw new Error('send failed')
    })
    await expect(
      notifyInBackground(true, 'Title', 'Body'),
    ).resolves.toBeUndefined()
    expect(mockLoggerError).toHaveBeenCalled()
  })

  it('logs permission-check failures and does not reject', async () => {
    mockIsPermissionGranted.mockRejectedValueOnce(new Error('plugin missing'))
    await expect(
      notifyInBackground(true, 'Title', 'Body'),
    ).resolves.toBeUndefined()
    expect(mockLoggerError).toHaveBeenCalled()
    expect(mockSendNotification).not.toHaveBeenCalled()
  })
})
