import { useEffect, useRef } from 'react'

type UseDelogoShortcutsOptions = {
  isActive: boolean
  onUndo: () => void
  onRedo: () => void
}

export function useDelogoShortcuts({
  isActive,
  onUndo,
  onRedo,
}: UseDelogoShortcutsOptions): void {
  const onUndoRef = useRef(onUndo)
  const onRedoRef = useRef(onRedo)
  onUndoRef.current = onUndo
  onRedoRef.current = onRedo

  useEffect(() => {
    if (!isActive) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key === 'z') {
        event.preventDefault()
        if (event.shiftKey) onRedoRef.current()
        else onUndoRef.current()
      } else if (key === 'y') {
        event.preventDefault()
        onRedoRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isActive])
}
