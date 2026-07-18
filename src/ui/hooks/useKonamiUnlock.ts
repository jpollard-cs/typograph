import { useEffect, useRef, useState } from 'react'

const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
] as const

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false

  return (
    target.closest('input, textarea, select') !== null ||
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  )
}

function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key
}

export function useKonamiUnlock(): boolean {
  const [unlocked, setUnlocked] = useState(false)
  const progressRef = useRef(0)

  useEffect(() => {
    if (unlocked) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditableTarget(event.target)
      ) {
        progressRef.current = 0
        return
      }

      const key = normalizeKey(event.key)
      const expectedKey = KONAMI_SEQUENCE[progressRef.current]

      if (key === expectedKey) {
        progressRef.current += 1
      } else {
        progressRef.current = key === KONAMI_SEQUENCE[0] ? 1 : 0
      }

      if (progressRef.current === KONAMI_SEQUENCE.length) {
        progressRef.current = 0
        setUnlocked(true)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [unlocked])

  return unlocked
}
