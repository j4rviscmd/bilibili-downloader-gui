import { useAppDispatch } from '@/app/store'
import type { BatchQueueItem } from '@/shared/queue'
import { enqueueBatch } from '@/shared/queue'
import { BatchQueueConfirmDialog } from '@/shared/ui/BatchQueueConfirmDialog'
import { toast } from '@/shared/ui/toast'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Adding at least this many videos at once asks for confirmation first. */
export const BATCH_CONFIRM_OVER = 50

type PendingBatch = {
  items: BatchQueueItem[]
  resolve: (added: boolean) => void
}

export function useAddBatchToQueue() {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const [pending, setPending] = useState<PendingBatch | null>(null)
  // The dialog's confirm button also closes it, and that close fires the
  // cancel path before the async enqueue finishes — this tells the two apart.
  const confirmingRef = useRef(false)

  const enqueue = useCallback(
    async (items: BatchQueueItem[]) => {
      const { added, skipped } = await dispatch(enqueueBatch(items)).unwrap()
      toast.success(
        skipped > 0
          ? t('batchQueue.added_with_skipped', { count: added, skipped })
          : t('batchQueue.added', { count: added }),
      )
    },
    [dispatch, t],
  )

  // Resolves true once the batch is in the queue, false when the user
  // backs out of the confirmation, so callers can keep their selection.
  const add = useCallback(
    (items: BatchQueueItem[]): Promise<boolean> =>
      new Promise((resolve) => {
        if (items.length >= BATCH_CONFIRM_OVER) {
          confirmingRef.current = false
          setPending({ items, resolve })
          return
        }
        enqueue(items).then(() => resolve(true))
      }),
    [enqueue],
  )

  const confirmDialog = pending ? (
    <BatchQueueConfirmDialog
      count={pending.items.length}
      onCancel={() => {
        if (confirmingRef.current) return
        pending.resolve(false)
        setPending(null)
      }}
      onConfirm={async () => {
        confirmingRef.current = true
        const { items, resolve } = pending
        setPending(null)
        await enqueue(items)
        resolve(true)
      }}
    />
  ) : null

  return { add, confirmDialog }
}
