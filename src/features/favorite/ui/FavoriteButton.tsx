/**
 * FavoriteButton — star toggle opening the favorite folder picker.
 *
 * Logged-in only. Folder states are cached per account and video for the
 * session; clicking a row optimistically toggles `favState` and reverts with
 * a toast when the write fails.
 */

import type { RootState } from '@/app/store'
import { store } from '@/app/store'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'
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
import type { FavoriteFolder } from '../types'

const EMPTY_FOLDERS: FavoriteFolder[] = []

type Props = {
  aid: number
  variant: 'labeled' | 'icon'
  className?: string
  prefetch?: boolean
}

export default function FavoriteButton({
  aid,
  variant,
  className,
  prefetch,
}: Props) {
  const { t } = useTranslation()
  const mid = useSelector((state: RootState) => state.user.data?.mid)
  const isLogin = useSelector((state: RootState) => state.user.data?.isLogin)
  const [open, setOpen] = useState(false)
  const [pendingFolderId, setPendingFolderId] = useState<number | null>(null)
  const owner = isLogin ? mid : undefined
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
    if (prefetch && folders == null) void load()
  }, [prefetch, owner, aid, folders == null])

  if (!owner) return null

  const starred = folders?.some((f) => f.favState === 1) ?? false
  const label = starred ? t('favorite.added') : t('favorite.add')

  const toggle = async (folder: FavoriteFolder) => {
    if (pendingFolderId != null) return
    setPendingFolderId(folder.id)
    const checked = folder.favState === 1
    const next = (folders ?? EMPTY_FOLDERS).map((f) =>
      f.id === folder.id ? { ...f, favState: checked ? 0 : 1 } : f,
    )
    cacheFavoriteFolders(owner, aid, next)
    try {
      await dealFavorite(
        aid,
        checked ? [] : [folder.id],
        checked ? [folder.id] : [],
      )
      // Why: the write changed folder media counts on the server — drop the
      // Favorites page's cached list so useFavorite refetches it (its effect
      // reruns whenever the cached list is emptied)
      store.dispatch(invalidateFolders())
    } catch (err) {
      // Restore only the failed folder onto the LATEST cached array so a
      // concurrent successful update of another folder survives the rollback
      const latest = getFavoriteFoldersFromCache(owner, aid)
      if (latest) {
        cacheFavoriteFolders(
          owner,
          aid,
          latest.map((f) =>
            f.id === folder.id ? { ...f, favState: checked ? 1 : 0 } : f,
          ),
        )
      }
      await reportFavoriteError(err)
    } finally {
      setPendingFolderId(null)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) void load()
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="favorite-button"
          aria-label={label}
          className={cn(
            'hover:bg-accent focus-visible:ring-ring inline-flex items-center justify-center gap-1 rounded-md p-1 text-sm outline-none focus-visible:ring-2',
            className,
          )}
        >
          <Star
            className="size-4"
            fill={starred ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          {variant === 'labeled' && <span>{label}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-3">
        <PopoverHeader>
          <PopoverTitle>{t('favorite.pickerTitle')}</PopoverTitle>
        </PopoverHeader>
        {folders == null ? (
          <p className="text-muted-foreground py-2 text-sm">
            {t('favorite.loading')}
          </p>
        ) : (
          <ul className="max-h-64 overflow-y-auto py-1">
            {folders.map((f) => (
              <li key={f.id}>
                <label
                  data-testid="favorite-folder-row"
                  data-folder-id={f.id}
                  data-default={f.isDefault}
                  data-checked={f.favState === 1}
                  className="hover:bg-accent flex cursor-pointer items-center gap-2 rounded-sm px-1 py-1 text-sm"
                >
                  <Checkbox
                    checked={f.favState === 1}
                    disabled={pendingFolderId != null}
                    aria-busy={pendingFolderId === f.id}
                    onCheckedChange={() => void toggle(f)}
                  />
                  <span className="flex-1 truncate">{f.title}</span>
                  <span className="text-muted-foreground text-xs">
                    ({f.mediaCount})
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground pt-1 text-xs">
          {t('favorite.pickerHint')}
        </p>
      </PopoverContent>
    </Popover>
  )
}
