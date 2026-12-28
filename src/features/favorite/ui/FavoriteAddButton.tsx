/**
 * FavoriteAddButton — preview-dialog favorite button: add-only.
 *
 * Shows as favorited when the video is in any folder (same rule as the
 * card star) and then stays disabled: the native player webview covers
 * HTML popovers, so the preview cannot offer folder choice or removal.
 * Folder selection and removal live on the URL page and list stars.
 * Clicking while unfavorited adds to the default folder only.
 */

import type { RootState } from '@/app/store'
import { store } from '@/app/store'
import { cn } from '@/lib/utils'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/animate-ui/radix/tooltip'
import { toast } from '@/shared/ui/toast'
import { Star } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import {
  dealFavorite,
  fetchVideoFavoriteFolders,
  reportFavoriteError,
} from '../api/favoriteApi'
import { invalidateFolders } from '../model/favoriteSlice'
import {
  cacheFavoriteFolders,
  getFavoriteFoldersFromCache,
  subscribeFavoriteStateCache,
} from '../model/favoriteStateCache'

type Props = {
  aid: number
  className?: string
}

export default function FavoriteAddButton({ aid, className }: Props) {
  const { t } = useTranslation()
  const mid = useSelector((state: RootState) => state.user.data?.mid)
  const isLogin = useSelector((state: RootState) => state.user.data?.isLogin)
  const owner = isLogin ? mid : undefined
  const [pending, setPending] = useState(false)
  const folders = useSyncExternalStore(subscribeFavoriteStateCache, () =>
    owner ? (getFavoriteFoldersFromCache(owner, aid) ?? null) : null,
  )

  const load = async () => {
    if (!owner || getFavoriteFoldersFromCache(owner, aid)) return
    try {
      const fresh = await fetchVideoFavoriteFolders(owner, aid)
      // Why: a toggle may have cached newer state while this fetch was in
      // flight — keep it instead of overwriting with the older response
      cacheFavoriteFolders(
        owner,
        aid,
        getFavoriteFoldersFromCache(owner, aid) ?? fresh,
      )
    } catch (err) {
      await reportFavoriteError(err)
    }
  }

  useEffect(() => {
    if (folders == null) void load()
  }, [owner, aid, folders == null])

  if (!owner || !folders) return null

  const defaultFolder = folders.find((f) => f.isDefault)
  if (!defaultFolder) return null

  const starred = folders.some((f) => f.favState === 1)
  const label = starred ? t('favorite.added') : t('favorite.add')

  const add = async () => {
    if (starred || pending) return
    setPending(true)
    const next = folders.map((f) =>
      f.id === defaultFolder.id ? { ...f, favState: 1 } : f,
    )
    cacheFavoriteFolders(owner, aid, next)
    try {
      await dealFavorite(aid, [defaultFolder.id], [])
      // Why: the write changed folder media counts on the server — drop the
      // Favorites page's cached list so useFavorite refetches it (its effect
      // reruns whenever the cached list is emptied)
      store.dispatch(invalidateFolders())
      toast.success(
        t('favorite.addedToFolder', { folder: defaultFolder.title }),
      )
    } catch (err) {
      // Restore only the default folder onto the LATEST cached array so a
      // concurrent successful update of another folder survives the rollback
      const latest = getFavoriteFoldersFromCache(owner, aid)
      if (latest) {
        cacheFavoriteFolders(
          owner,
          aid,
          latest.map((f) =>
            f.id === defaultFolder.id ? { ...f, favState: 0 } : f,
          ),
        )
      }
      await reportFavoriteError(err)
    } finally {
      setPending(false)
    }
  }

  const button = (
    <button
      type="button"
      data-testid="favorite-add"
      aria-label={label}
      aria-pressed={starred}
      aria-busy={pending || undefined}
      disabled={starred || pending}
      onClick={() => void add()}
      className={cn(
        'hover:bg-accent focus-visible:ring-ring inline-flex items-center justify-center gap-1 rounded-md p-1 text-sm outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
    >
      <Star
        className="size-4"
        fill={starred ? 'currentColor' : 'none'}
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  )

  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* Focusable wrapper so the keyboard can reach the tooltip while
              the disabled button itself cannot take focus */}
          <span tabIndex={starred ? 0 : undefined} className="inline-flex">
            {button}
          </span>
        </TooltipTrigger>
        {starred && (
          <TooltipContent side="right" align="start" arrow>
            <p className="max-w-xs">{t('favorite.removeInList')}</p>
          </TooltipContent>
        )}
      </Tooltip>
    </TooltipProvider>
  )
}
