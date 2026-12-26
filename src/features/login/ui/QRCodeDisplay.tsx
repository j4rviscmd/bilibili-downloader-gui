/**
 * QRCodeDisplay Component
 *
 * Displays the QR code for Bilibili login with real-time status updates.
 * This component handles the complete QR code login UI including:
 *
 * - QR code generation and display
 * - Status indicators (waiting, scanned, success, expired, error)
 * - Automatic navigation after successful login
 * - Refresh functionality for expired/error states
 * - Loading states during generation
 *
 * The component uses the {@link useLogin} hook for state management and
 * automatically generates a QR code on mount.
 *
 * @module QRCodeDisplay
 *
 * @example
 * ```tsx
 * import { QRCodeDisplay } from '@/features/login'
 *
 * function LoginPage() {
 *   return <QRCodeDisplay />
 * }
 * ```
 */

import { useUser } from '@/features/user'
import { logger } from '@/shared/lib/logger'
import { mapBackendError } from '@/shared/lib/mapBackendError'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import {
  CheckCircle,
  Loader2,
  RefreshCw,
  Smartphone,
  XCircle,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router'
import { setQrStatus } from '../model/loginSlice'
import { useLogin } from '../model/useLogin'

/**
 * QRCodeDisplay component props.
 */
export type QRCodeDisplayProps = {
  /** Optional callback invoked after successful login (after success animation). */
  onSuccess?: () => void
}

/**
 * Status configuration for display.
 *
 * @interface StatusConfig
 * @property {React.ReactNode} icon - Icon component to display
 * @property {string} text - Status message text
 * @property {string} colorClass - Tailwind CSS class for text color
 */
interface StatusConfig {
  icon: React.ReactNode
  text: string
  colorClass: string
}

/**
 * Displays the QR code for Bilibili login with status updates.
 *
 * This component:
 * 1. Automatically generates a QR code on mount
 * 2. Shows loading state while generating
 * 3. Displays the QR code with status icon and message
 * 4. Handles expired/error states with refresh button
 * 5. Automatically navigates to home after successful login
 * 6. Cleans up polling and timers on unmount
 *
 * @returns {JSX.Element} The QR code display component
 *
 * @example
 * ```tsx
 * <QRCodeDisplay />
 * ```
 */
export function QRCodeDisplay({ onSuccess }: QRCodeDisplayProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const { getUserInfo } = useUser()
  const {
    qrCodeImage,
    qrStatus,
    statusMessage,
    isQrLoading,
    error,
    generateNewQrCode,
    stopPolling,
  } = useLogin()

  // Track if we've handled the success state to prevent duplicate navigation
  // Start with true to prevent stale success state from triggering navigation
  const [hasHandledSuccess, setHasHandledSuccess] = useState(true)
  // Use ref for navigation timer to survive re-renders and prevent memory leaks
  const navigationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  /**
   * Generate a QR code on mount.
   *
   * `generateNewQrCode` already clears prior QR UI state (via `clearQrCode`);
   * do not call `resetLogin()` here — it would wipe the just-saved session
   * and reset the login method to Firefox (see PR #546).
   */
  useEffect(() => {
    generateNewQrCode().then(() => {
      // Enable success handling only after new QR code is generated
      setHasHandledSuccess(false)
    })
  }, [])

  /**
   * Cleanup effect - stop polling and clear navigation timer on unmount.
   *
   * Ensures all resources are properly cleaned up when the component
   * is destroyed to prevent memory leaks and unnecessary API calls.
   */
  useEffect(() => {
    return () => {
      stopPolling()
      if (navigationTimerRef.current) {
        clearTimeout(navigationTimerRef.current)
      }
    }
  }, [])

  /**
   * Handle login success - navigate to home or invoke onSuccess after short delay.
   *
   * This effect:
   * 1. Detects when login status changes to 'success'
   * 2. Prevents duplicate handling with hasHandledSuccess flag
   * 3. Requires qrCodeImage to exist (guards against stale success state)
   * 4. Stops polling immediately
   * 5. Refreshes user info to update app bar
   * 6. After 1.5s delay to show success animation, either calls onSuccess
   *    (when rendered inside a dialog) or navigates to home (standalone page)
   *
   * The onSuccess callback allows QRCodeLoginDialog to auto-close after a
   * successful login without relying on navigation side-effects.
   */
  useEffect(() => {
    // Only run once when qrStatus becomes 'success' AND qrCodeImage exists
    // (qrCodeImage guard prevents navigation on stale success state from previous session)
    if (qrStatus === 'success' && qrCodeImage && !hasHandledSuccess) {
      setHasHandledSuccess(true)

      // Stop polling immediately to prevent unnecessary API calls
      stopPolling()

      // Verify that the QR login actually established a valid session before
      // closing the dialog or navigating. If verification fails, keep the
      // dialog open and surface an error so the user can retry instead of
      // showing a false "success" that leaves the AppBar in a logged-out
      // state (see review P1).
      getUserInfo()
        .then((user) => {
          if (!user.data.isLogin) {
            logger.error(
              'QRCodeDisplay: getUserInfo after QR success returned isLogin=false',
              user,
            )
            // Why: setQrStatus only: the error tile already renders the mapped
            // message; setError would duplicate it in the <p> below.
            dispatch(
              setQrStatus({
                status: 'error',
                message: 'ERR::QR_VERIFY_FAILED',
              }),
            )
            return
          }
          // After delay to show success message, either close dialog or navigate
          navigationTimerRef.current = setTimeout(() => {
            if (onSuccess) {
              onSuccess()
            } else {
              navigate('/search')
            }
          }, 1500)
        })
        .catch((e) => {
          logger.error('QRCodeDisplay: Failed to get user info after login', e)
          // Why: setQrStatus only — same rationale as the isLogin=false branch.
          dispatch(
            setQrStatus({
              status: 'error',
              message: 'ERR::QR_VERIFY_FAILED',
            }),
          )
        })
    }
  }, [
    qrStatus,
    qrCodeImage,
    hasHandledSuccess,
    onSuccess,
    navigate,
    getUserInfo,
    dispatch,
  ])

  /**
   * Gets the status configuration based on current QR code status.
   *
   * Returns the appropriate icon, text, and color class for display
   * based on the current authentication status.
   *
   * @returns {StatusConfig} Object containing icon, text, and color class
   */
  const getStatusConfig = (): StatusConfig => {
    switch (qrStatus) {
      case 'success':
        return {
          icon: <CheckCircle className="h-5 w-5 text-green-500" />,
          text: t('login.loginSuccess', 'Login successful!'),
          colorClass: 'text-green-500',
        }
      case 'expired':
        return {
          icon: <XCircle className="h-5 w-5 text-red-500" />,
          text: t('login.qrExpired', 'QR code expired'),
          colorClass: 'text-red-500',
        }
      case 'error': {
        const mappedKey = statusMessage ? mapBackendError(statusMessage) : null
        return {
          icon: <XCircle className="h-5 w-5 text-red-500" />,
          text: mappedKey
            ? t(mappedKey)
            : statusMessage || t('login.loginFailed', 'Login failed'),
          colorClass: 'text-red-500',
        }
      }
      case 'scannedWaitingConfirm':
        return {
          icon: <Smartphone className="h-5 w-5 text-blue-500" />,
          text: t('login.confirmOnPhone', 'Confirm on your phone'),
          colorClass: 'text-blue-500',
        }
      case 'waitingForScan':
        return {
          icon: null,
          text: t('login.scanWithApp', 'Scan with Bilibili App'),
          colorClass: 'text-muted-foreground',
        }
      default:
        return { icon: null, text: '', colorClass: 'text-muted-foreground' }
    }
  }

  const statusConfig = getStatusConfig()

  /**
   * Initial loading state.
   *
   * Shows a spinner while the QR code is being generated.
   * Only displays on first load when there's no existing QR code.
   */
  if (isQrLoading && !qrCodeImage) {
    return (
      <div className="flex flex-col items-center justify-center p-8">
        <Loader2 className="text-primary h-12 w-12 animate-spin" />
        <p className="text-muted-foreground mt-4 text-sm">
          {t('login.generatingQR', 'Generating QR code...')}
        </p>
      </div>
    )
  }

  /**
   * Main QR code display.
   *
   * Shows:
   * - The QR code image (or loading placeholder)
   * - Expired overlay with refresh button (when expired)
   * - Status icon and message
   * - Error message (if any)
   * - Instructions (when waiting for scan)
   * - Refresh button (when expired/error)
   */
  return (
    <div className="flex flex-col items-center space-y-4">
      {/* QR Code Image */}
      <div className="relative">
        {qrCodeImage ? (
          <img
            src={qrCodeImage}
            alt="Bilibili Login QR Code"
            className={cn(
              'h-48 w-48 rounded-lg border',
              qrStatus === 'expired' && 'opacity-50',
            )}
          />
        ) : (
          <div className="bg-muted flex h-48 w-48 items-center justify-center rounded-lg border">
            <Loader2 className="text-muted-foreground h-8 w-8 animate-spin" />
          </div>
        )}

        {/* Expired overlay - shown when QR code has expired */}
        {qrStatus === 'expired' && (
          <div className="bg-background/80 absolute inset-0 flex items-center justify-center rounded-lg">
            <Button
              variant="outline"
              size="sm"
              onClick={generateNewQrCode}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              {t('login.refresh', 'Refresh')}
            </Button>
          </div>
        )}
      </div>

      {/* Status indicator with icon and message */}
      <div className={cn('flex items-center gap-2', statusConfig.colorClass)}>
        {statusConfig.icon}
        <span
          className={cn(
            'text-sm font-medium',
            qrStatus === 'error' && 'select-text',
          )}
        >
          {statusConfig.text}
        </span>
      </div>

      {/* Error message - shown when polling fails */}
      {error && (
        <p className="text-sm text-red-500 select-text">
          {(() => {
            const k = mapBackendError(error)
            return k ? t(k) : error
          })()}
        </p>
      )}

      {/* Instructions - shown when waiting for user to scan */}
      {qrStatus === 'waitingForScan' && (
        <p className="text-muted-foreground text-center text-xs">
          {t(
            'login.instructions',
            'Open Bilibili App on your phone and scan this QR code to log in',
          )}
        </p>
      )}

      {/* Refresh button - shown for expired/error states */}
      {(qrStatus === 'expired' || qrStatus === 'error') && (
        <Button variant="outline" onClick={generateNewQrCode} className="gap-2">
          <RefreshCw className="h-4 w-4" />
          {t('login.tryAgain', 'Try Again')}
        </Button>
      )}
    </div>
  )
}

export default QRCodeDisplay
