import { store, useSelector } from '@/app/store'
import { setFirefoxPermissionDismissed } from '@/features/init'
import { QRCodeLoginDialog } from '@/features/login'
import AppBarThemePresetButton from '@/features/preference/ui/AppBarThemePresetButton'
import LanguageSwitcher from '@/features/preference/ui/LanguageSwitcher'
import ToggleThemeButton from '@/features/preference/ui/ToggleThemeButton'
import { UpdateAvailableButton } from '@/features/updater'
import type { User } from '@/features/user'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { logger } from '@/shared/lib/logger'
import { Button } from '@/shared/ui/button'
import { GitHubStars } from '@/shared/ui/GitHubStars'
import { Separator } from '@/shared/ui/separator'
import { Check, Copy, LogIn, TriangleAlert, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Masks the last 3 characters of a username for privacy.
 *
 * Replaces the last 3 characters with asterisks. If the username is
 * 3 characters or less, masks all characters.
 *
 * @param userName - The username to mask
 * @returns The masked username (e.g., "user***" or "***")
 */
function maskUserName(userName: string | undefined): string {
  if (!userName) return ''
  if (userName.length <= 3) return '*'.repeat(userName.length)
  return userName.slice(0, -3) + '***'
}

type Props = {
  readonly user: User
  readonly theme: 'light' | 'dark'
  readonly setTheme: (theme: 'light' | 'dark') => void
}

/**
 * Application top bar component.
 *
 * Displays:
 * - Logged-in username (masked for privacy)
 * - GitHub repository stars (with caching)
 * - Language switcher
 * - Theme toggle button
 *
 * Horizontal framing (the centered content rail) is owned by the
 * PageLayoutShell header wrapper, not this component.
 */
function AppBar({ user, theme, setTheme }: Props) {
  const { t } = useTranslation()
  const [isQrLoginDialogOpen, setIsQrLoginDialogOpen] = useState(false)
  const [nameCopied, setNameCopied] = useState(false)
  const copiedTimerRef = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(copiedTimerRef.current), [])
  const showGithubStars = useSelector(
    (state) => state.settings.showGithubStars ?? true,
  )
  const firefoxAccessDenied = useSelector(
    (state) => state.init.firefoxAccessDenied,
  )
  const loginMethod = useSelector((state) => state.login.loginMethod)

  const maskedUserName = user.data.isLogin ? maskUserName(user.data.uname) : ''
  const hasUsername = user.data.isLogin && user.data.uname
  const isLoggedIn = user.hasCookie && user.data.isLogin
  const needsFirefoxPermission =
    firefoxAccessDenied && loginMethod === 'firefox' && !isLoggedIn

  const handleCopyUserName = async () => {
    try {
      await navigator.clipboard.writeText(user.data.uname)
      setNameCopied(true)
      window.clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = window.setTimeout(
        () => setNameCopied(false),
        2000,
      )
    } catch (e) {
      logger.error('AppBar: failed to copy user name', e)
    }
  }

  return (
    <>
      <div className="flex h-9 w-full items-center justify-between px-3 sm:px-6">
        <div className="flex items-center gap-2">
          <UserRound
            className="text-muted-foreground size-4"
            aria-hidden="true"
          />
          {isLoggedIn ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="cursor-help text-sm"
                    data-testid="appbar-user-name"
                    tabIndex={0}
                    role="button"
                    onKeyDown={(event) => {
                      if (!hasUsername) return
                      if (event.key !== 'Enter' && event.key !== ' ') return
                      event.preventDefault()
                      handleCopyUserName()
                    }}
                  >
                    {maskedUserName || t('user.not_logged_in')}
                  </span>
                </TooltipTrigger>
                {hasUsername && (
                  <TooltipContent>
                    <span className="flex items-center gap-1.5">
                      <p>{user.data.uname}</p>
                      {/* Why: the trigger shows a masked name (e.g. someu***), so
                          the full name exists only here — a copy button instead of
                          select-text (CLAUDE.md "Text Selection": tooltip-only
                          copyable text gets a copy button, not selectable text). */}
                      <button
                        type="button"
                        onClick={handleCopyUserName}
                        className="opacity-70 transition-opacity hover:opacity-100"
                        aria-label={t('common.copy')}
                        data-testid="appbar-user-copy"
                        data-copied={nameCopied || undefined}
                      >
                        {nameCopied ? (
                          <Check className="size-3.5" aria-hidden />
                        ) : (
                          <Copy className="size-3.5" aria-hidden />
                        )}
                      </button>
                    </span>
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          ) : (
            <>
              <span className="text-sm">{t('user.not_logged_in')}</span>
              <Button
                variant="default"
                size="sm"
                className="h-6 gap-1 px-2 text-xs"
                data-testid="appbar-login-button"
                onClick={() => setIsQrLoginDialogOpen(true)}
              >
                <LogIn className="size-3" />
                {t('login.loginButton')}
              </Button>
              {needsFirefoxPermission && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="destructive"
                        size="sm"
                        className="h-6 gap-1 px-2 text-xs"
                        onClick={() =>
                          store.dispatch(setFirefoxPermissionDismissed(false))
                        }
                      >
                        <TriangleAlert className="size-3" aria-hidden="true" />
                        {t('login.firefoxPermissionAppBar')}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{t('login.firefoxPermissionAppBarTooltip')}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          {/* Grouping: app/repo status (update offer, GitHub stars) left of
              the separator, preference controls (language, theme) right. */}
          <UpdateAvailableButton />
          {showGithubStars && (
            <>
              <GitHubStars owner="j4rviscmd" repo="bilibili-downloader-gui" />
              {/*
               * Constraint: keep the `data-[orientation=vertical]:` variant. A plain `h-4`
               * loses CSS specificity to shadcn's default `data-[orientation=vertical]:h-full`
               * and collapses to height:0 (invisible). See src/shared/ui/separator.tsx.
               */}
              <Separator
                orientation="vertical"
                className="data-[orientation=vertical]:h-4"
              />
            </>
          )}
          <LanguageSwitcher />
          <AppBarThemePresetButton />
          <ToggleThemeButton theme={theme} setTheme={setTheme} />
        </div>
      </div>
      <QRCodeLoginDialog
        open={isQrLoginDialogOpen}
        onOpenChange={setIsQrLoginDialogOpen}
      />
    </>
  )
}

export default AppBar
