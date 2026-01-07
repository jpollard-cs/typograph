import { useEffect } from 'react'

/**
 * Custom hook for global keyboard shortcuts
 */
export function useKeyboardShortcuts(handlers: {
  handleUndo: () => void
  handleRedo: () => void
  handleEscape?: () => void
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement).isContentEditable
      ) {
        return
      }

      const isCtrlOrCmd = e.ctrlKey || e.metaKey

      switch (e.key.toLowerCase()) {
        case 'z':
          if (isCtrlOrCmd) {
            e.preventDefault()
            if (e.shiftKey) {
              handlers.handleRedo()
            } else {
              handlers.handleUndo()
            }
          }
          break

        case 'y':
          if (isCtrlOrCmd) {
            e.preventDefault()
            handlers.handleRedo()
          }
          break

        case 'escape':
          handlers.handleEscape?.()
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handlers])
}
