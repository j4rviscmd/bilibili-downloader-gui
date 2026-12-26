import { useAppDispatch, useSelector } from '@/app/store'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { setShowDialog, useUpdateDownload } from '@/features/updater'
import {
  Progress,
  ProgressTrack,
  ProgressValue,
} from '@/shared/animate-ui/base/progress'
import { Download, RefreshCw, X } from 'lucide-react'
import React from 'react'
import { useTranslation } from 'react-i18next'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/**
 * Markdown rendering components for release notes.
 *
 * Defined at module level to avoid re-creation on every render,
 * preserving the effectiveness of React.memo.
 */
const markdownComponents = {
  h1: ({ children }: { children?: React.ReactNode }) => (
    <h1 className="mb-4 text-xl font-bold">{children}</h1>
  ),
  h2: ({ children }: { children?: React.ReactNode }) => (
    <h2 className="mt-4 mb-3 text-lg font-semibold">{children}</h2>
  ),
  h3: ({ children }: { children?: React.ReactNode }) => (
    <h3 className="mt-3 mb-2 text-base font-medium">{children}</h3>
  ),
  p: ({ children }: { children?: React.ReactNode }) => (
    <p className="mb-2 leading-relaxed">{children}</p>
  ),
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul className="mb-3 list-inside list-disc space-y-1">{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol className="mb-3 list-inside list-decimal space-y-1">{children}</ol>
  ),
  li: ({ children }: { children?: React.ReactNode }) => (
    <li className="ml-4">{children}</li>
  ),
  code: ({ children }: { children?: React.ReactNode }) => (
    <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
      {children}
    </code>
  ),
  pre: ({ children }: { children?: React.ReactNode }) => (
    <pre className="bg-muted mb-3 overflow-x-auto rounded-md p-3">
      {children}
    </pre>
  ),
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary hover:text-primary/80 underline"
    >
      {children}
    </a>
  ),
  strong: ({ children }: { children?: React.ReactNode }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  blockquote: ({ children }: { children?: React.ReactNode }) => (
    <blockquote className="border-muted-foreground/20 my-3 border-l-4 pl-4 italic">
      {children}
    </blockquote>
  ),
}

/**
 * Update notification dialog component.
 *
 * Displays a notification when an update is available, shows release notes,
 * handles download progress, and provides update/cancel actions.
 */
export const UpdateNotification = React.memo(() => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()

  const updater = useSelector((state) => state.updater)
  const { handleUpdate, handleRetry, handleRestart, handleSkipVersion } =
    useUpdateDownload()

  const handleOpenChange = (open: boolean) => {
    if (!open) dispatch(setShowDialog(false))
  }
  const updateButtonRef = React.useRef<HTMLButtonElement>(null)

  const handleOpenAutoFocus = (event: Event) => {
    // Focus the primary action ("Update Now"): skip is the opt-out
    // secondary and must not receive the default first-focusable spot.
    // Guarded so a disabled button (mid-download reopen) falls back to
    // Radix's default focus behavior.
    if (updateButtonRef.current && !updateButtonRef.current.disabled) {
      event.preventDefault()
      updateButtonRef.current.focus()
    }
  }

  return (
    // Why Dialog instead of the previous AlertDialog: #599 removed the
    // "Later" button, so closing relies on ESC / the header X / overlay
    // click — AlertDialog has no X and never dismisses on overlay click,
    // while Dialog routes every close path through onOpenChange.
    <Dialog open={updater.showDialog} onOpenChange={handleOpenChange}>
      {/* Height policy: only the notes-related branches (spinner while
          fetching vs. the markdown scroller) get a fixed height so the
          dialog does not resize when the fetch resolves. The compact
          states (progress bar, ready, error) size to their content. */}
      <DialogContent
        className="flex max-h-[90vh] !max-w-4xl flex-col"
        onOpenAutoFocus={handleOpenAutoFocus}
      >
        <DialogHeader className="place-items-start text-left">
          <DialogTitle className="select-text">
            {t('updater.title', { version: `v${updater.latestVersion}` })}
          </DialogTitle>
          <DialogDescription>
            <span className="flex flex-wrap items-center gap-2">
              <span>{t('updater.description')}</span>
              <span className="text-muted-foreground">
                {t('updater.current_label')}
              </span>
              <Badge variant="secondary" className="select-text">
                v{updater.currentVersion}
              </Badge>
              <span className="text-muted-foreground">→</span>
              <span className="text-muted-foreground">
                {t('updater.latest_label')}
              </span>
              <Badge variant="default" className="select-text">
                v{updater.latestVersion}
              </Badge>
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="my-4 flex min-h-0 flex-1 flex-col">
          {updater.isDownloading ? (
            <Progress value={Math.round(updater.downloadProgress)}>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {t('updater.downloading')}
                </span>
                <span className="font-medium">
                  <ProgressValue />%
                </span>
              </div>
              <div className="mt-2 w-full">
                <ProgressTrack />
              </div>
            </Progress>
          ) : updater.isUpdateReady ? (
            <div className="rounded-md bg-green-50 p-4 dark:bg-green-950">
              <p className="text-sm font-medium text-green-800 dark:text-green-200">
                {t('updater.ready')}
              </p>
              <p className="mt-1 text-xs text-green-700 dark:text-green-300">
                {t('updater.ready_description')}
              </p>
            </div>
          ) : updater.error ? (
            <div className="bg-destructive/10 rounded-md p-4">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0">
                  <X className="text-destructive size-5" />
                </div>
                <div className="flex-1">
                  <p className="text-destructive text-sm font-medium">
                    {t('updater.error.title')}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs select-text">
                    {updater.error}
                  </p>
                </div>
              </div>
            </div>
          ) : updater.releaseNotes ? (
            <div className="border-border flex h-[70vh] min-h-0 flex-col rounded-md border">
              <div className="overflow-y-auto p-4">
                <div className="markdown-body text-sm select-text">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={markdownComponents}
                  >
                    {updater.releaseNotes}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          ) : (
            // Same fixed height as the notes branch so the spinner→notes
            // transition does not resize the dialog; centers both axes.
            <div className="flex h-[70vh] items-center justify-center">
              <RefreshCw className="text-muted-foreground size-6 animate-spin" />
            </div>
          )}
        </div>

        <DialogFooter>
          {updater.isUpdateReady ? (
            // Why no close button here: the update is already staged, so
            // the only meaningful action is restart; the X button, overlay
            // click, and ESC still close (issue #599 removed "Later").
            <Button onClick={handleRestart}>
              <RefreshCw className="mr-2 size-4" />
              {t('updater.actions.restart')}
            </Button>
          ) : updater.error ? (
            <>
              {/* DialogClose routes the cancel through onOpenChange —
                  the single close path (ESC/X/overlay use it too). */}
              <DialogClose asChild>
                <Button variant="outline">{t('updater.actions.cancel')}</Button>
              </DialogClose>
              <Button onClick={handleRetry} variant="default">
                <RefreshCw className="mr-2 size-4" />
                {t('updater.actions.retry')}
              </Button>
            </>
          ) : (
            <>
              <DialogClose asChild>
                <Button
                  variant="outline"
                  onClick={() => handleSkipVersion(updater.latestVersion)}
                  disabled={updater.isDownloading}
                >
                  {t('updater.actions.skip_version')}
                </Button>
              </DialogClose>
              <Button
                ref={updateButtonRef}
                onClick={handleUpdate}
                disabled={updater.isDownloading}
              >
                {updater.isDownloading ? (
                  <>
                    <RefreshCw className="mr-2 size-4 animate-spin" />
                    {t('updater.actions.downloading')}
                  </>
                ) : (
                  <>
                    <Download className="mr-2 size-4" />
                    {t('updater.actions.update_now')}
                  </>
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
})

UpdateNotification.displayName = 'UpdateNotification'
