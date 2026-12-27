import { useCallback, useEffect, useMemo, useState } from 'react'

export function useListSelection<K>(keys: readonly K[], active = true) {
  const [selected, setSelected] = useState<ReadonlySet<K>>(() => new Set())
  // Why: intersect with keys so rows that disappear (folder switch, filter,
  // refresh) drop out of the selection automatically (issue #1064).
  const selectedKeys = useMemo(
    () => keys.filter((k) => selected.has(k)),
    [keys, selected],
  )
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev
      const present = new Set(keys)
      const next = new Set<K>()
      for (const k of prev) {
        if (present.has(k)) next.add(k)
      }
      return next.size === prev.size ? prev : next
    })
  }, [keys])
  const allSelected = keys.length > 0 && selectedKeys.length === keys.length
  const isSelected = useCallback((key: K) => selected.has(key), [selected])
  const toggle = useCallback((key: K) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])
  const toggleAll = useCallback(() => {
    setSelected((prev) =>
      keys.length > 0 && keys.every((k) => prev.has(k))
        ? new Set()
        : new Set(keys),
    )
  }, [keys])
  const clear = useCallback(() => setSelected(new Set()), [])
  useEffect(() => {
    // Why: pages stay mounted while hidden (PersistentPageLayout), so callers
    // gate Ctrl+A with the active route (src/shared/layout/PersistentPageLayout.tsx).
    if (!active) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !/^a$/i.test(event.key)) return
      const target = event.target as HTMLElement | null
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      )
        return
      if (window.getSelection()?.toString()) return
      event.preventDefault()
      toggleAll()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [active, toggleAll])
  return { selectedKeys, allSelected, isSelected, toggle, toggleAll, clear }
}
