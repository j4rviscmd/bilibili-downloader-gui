import type { RootState } from '@/app/store'
import { Star } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { useSelector } from 'react-redux'
import {
  getFavoritedVideoIds,
  loadFavoritedVideoIds,
  subscribeFavoriteStateCache,
} from '../model/favoriteStateCache'

type Props = {
  aid: number
  className?: string
}

export default function FavoritedStar({ aid, className }: Props) {
  const { t } = useTranslation()
  const owner = useSelector((state: RootState) =>
    state.user.data?.isLogin ? state.user.data.mid : undefined,
  )
  const ids = useSyncExternalStore(subscribeFavoriteStateCache, () =>
    owner ? getFavoritedVideoIds(owner) : null,
  )
  const loaded = ids != null || !owner

  useEffect(() => {
    if (owner && !loaded) void loadFavoritedVideoIds(owner)
  }, [loaded, owner])

  if (!ids?.has(aid)) return null

  return (
    <div className={className}>
      <span
        data-testid="favorited-star"
        role="img"
        aria-label={t('favorite.favorited_star_label')}
        className="m-1 flex size-6 items-center justify-center rounded-full bg-black/60 text-white"
      >
        <Star className="size-3.5" fill="currentColor" aria-hidden />
      </span>
    </div>
  )
}
