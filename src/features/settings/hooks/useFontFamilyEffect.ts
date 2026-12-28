import { useSelector } from '@/app/store'
import { applyFont } from '@/features/settings/lib/fonts'
import { useEffect } from 'react'

export function useFontFamilyEffect() {
  const fontFamily = useSelector((state) => state.settings.fontFamily)

  useEffect(() => {
    applyFont(fontFamily)
  }, [fontFamily])
}
