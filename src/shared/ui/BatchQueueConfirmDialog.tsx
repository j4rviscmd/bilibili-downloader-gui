import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type Props = {
  count: number
  title?: ReactNode
  body?: ReactNode
  confirmLabel?: ReactNode
  onCancel: () => void
  onConfirm: () => void
}

export function BatchQueueConfirmDialog({
  count,
  title,
  body,
  confirmLabel,
  onCancel,
  onConfirm,
}: Props) {
  const { t } = useTranslation()
  const [returnFocusTo] = useState(() =>
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  )
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel()
      }}
    >
      <AlertDialogContent
        data-testid="batch-queue-confirm"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>
            {title ?? t('batchQueue.confirm_title', { count })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {body ?? t('batchQueue.confirm_body')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="batch-queue-confirm-cancel">
            {t('actions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            /* Why: the download/playlist flows and their E2E specs still
               target "batch-queue-confirm-add"; the generic id applies only
               when confirmLabel overrides the label (favorites remove
               dialog) */
            data-testid={
              confirmLabel
                ? 'batch-queue-confirm-action'
                : 'batch-queue-confirm-add'
            }
            onClick={onConfirm}
          >
            {confirmLabel ?? t('batchQueue.confirm_add')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
