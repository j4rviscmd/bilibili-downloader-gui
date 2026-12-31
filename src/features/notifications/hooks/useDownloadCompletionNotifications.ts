import { useSelector } from '@/app/store'
import i18n from '@/i18n'
import { logger } from '@/shared/lib/logger'
import { notifyInBackground } from '@/shared/lib/osNotification'
import { getCurrentWindow, UserAttentionType } from '@tauri-apps/api/window'
import { useEffect, useRef } from 'react'

import { deriveDownloadPhase } from '../lib/downloadPhase'

/**
 * Flash the taskbar and notify the OS when all downloads settle.
 *
 * Listens to the queue, derives the phase, and on the single `active →
 * settled` edge fires one taskbar flash:
 *  - `Critical` when any part errored
 *  - `Informational` on pure success
 *  - OS notification (only while the window is unfocused) when any part
 *    succeeded
 *
 * "All cancelled" (`hasSuccess=false && hasError=false`) is skipped, so
 * cancelling every part never triggers a flash.
 *
 * Stopping the flash is left to the OS: Tauri's `requestUserAttention`
 * auto-stops once the window regains focus on both Windows and macOS, so no
 * focus listener is needed here.
 *
 * Must be mounted exactly once at the app root (see App.tsx).
 */
export function useDownloadCompletionNotifications(): void {
  const queue = useSelector((state) => state.queue)
  const flashEnabled = useSelector(
    (state) => state.settings.flashTaskbarOnComplete ?? true,
  )
  const notifyComplete = useSelector(
    (state) => state.settings.notifyOnDownloadComplete ?? true,
  )

  const prevPhaseRef = useRef<'idle' | 'active' | 'settled'>('idle')
  // Why: one set doubles as "terminal before this batch" (retained Finished
  // history) and "already tallied this batch": "Clear finished" can remove
  // settled sessions from the queue mid-batch, so results are accumulated
  // per part when it settles instead of recomputed from the queue snapshot
  // when the batch lands.
  const batchTerminalIdsRef = useRef<Set<string>>(new Set())
  const batchCountsRef = useRef({ done: 0, failed: 0 })

  useEffect(() => {
    const current = deriveDownloadPhase(queue)
    const prev = prevPhaseRef.current
    prevPhaseRef.current = current.phase

    const tallySettledParts = (): void => {
      for (const q of queue) {
        if (q.parentId == null || batchTerminalIdsRef.current.has(q.downloadId))
          continue
        if (q.status === 'done') {
          batchTerminalIdsRef.current.add(q.downloadId)
          batchCountsRef.current.done++
        } else if (q.status === 'error') {
          batchTerminalIdsRef.current.add(q.downloadId)
          batchCountsRef.current.failed++
        }
      }
    }

    if (current.phase === 'active') {
      if (prev !== 'active') {
        // Settled sessions stay in the queue as Finished history; exclude
        // their parts from this batch's counts and all-cancelled check.
        batchTerminalIdsRef.current = new Set(
          queue
            .filter(
              (q) =>
                q.parentId != null &&
                (q.status === 'done' ||
                  q.status === 'error' ||
                  q.status === 'cancelled'),
            )
            .map((q) => q.downloadId),
        )
        batchCountsRef.current = { done: 0, failed: 0 }
      }
      tallySettledParts()
      return
    }

    if (prev !== 'active' || current.phase !== 'settled') return
    tallySettledParts()

    const { done, failed } = batchCountsRef.current

    // Skip pure all-cancelled completion (no success and no error).
    if (done === 0 && failed === 0) return

    if (flashEnabled) {
      const attention =
        failed > 0
          ? UserAttentionType.Critical
          : UserAttentionType.Informational
      getCurrentWindow()
        .requestUserAttention(attention)
        .catch((e) => logger.error('requestUserAttention failed', e))
    }

    if (done > 0) {
      const body =
        failed > 0
          ? i18n.t('notifications.download_complete_mixed_body', {
              done,
              failed,
            })
          : i18n.t('notifications.download_complete_body', { count: done })
      void notifyInBackground(
        notifyComplete,
        i18n.t('notifications.download_complete_title'),
        body,
      )
    }
  }, [queue, flashEnabled, notifyComplete])
}
