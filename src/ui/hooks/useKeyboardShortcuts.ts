import { useEffect } from 'react'

interface UseKeyboardShortcutsProps {
  onUndo: () => void
  onRedo: () => void
  onCancelGroup: () => void
  groupMode: boolean
  enabled?: boolean
}

export function useKeyboardShortcuts({
  onUndo,
  onRedo,
  onCancelGroup,
  groupMode,
  enabled = true,
}: UseKeyboardShortcutsProps) {
  useEffect(() => {
    if (!enabled) return

    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip if user is typing in an input/textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return
      }

      // Undo: Ctrl/Cmd + Z
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        onUndo()
      }
      // Redo: Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault()
        onRedo()
      }
      // Escape to cancel group mode
      if (e.key === 'Escape' && groupMode) {
        onCancelGroup()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled, onUndo, onRedo, groupMode, onCancelGroup])
}
