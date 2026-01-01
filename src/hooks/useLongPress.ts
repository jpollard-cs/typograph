import { useRef, useState, useCallback, useEffect } from 'react'

export interface UseLongPressOptions {
  onLongPress?: (id: string) => void
  delay?: number
  id: string
}

export interface UseLongPressReturn {
  isLongPressing: boolean
  handleTouchStart: (e: React.TouchEvent) => void
  handleTouchEnd: (e: React.TouchEvent) => void
  handleTouchMove: () => void
}

/**
 * Custom hook for detecting long-press gestures on touch devices
 *
 * @param options Configuration options
 * @returns Touch event handlers and pressing state
 *
 * @example
 * const { isLongPressing, handleTouchStart, handleTouchEnd, handleTouchMove } = useLongPress({
 *   id: nodeId,
 *   onLongPress: (id) => console.log('Long pressed:', id),
 *   delay: 500
 * })
 */
export function useLongPress({
  onLongPress,
  delay = 500,
  id,
}: UseLongPressOptions): UseLongPressReturn {
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [isLongPressing, setIsLongPressing] = useState(false)
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null)

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      // Don't trigger long-press if clicking on buttons or interactive elements
      const target = e.target as HTMLElement
      if (
        target.tagName === 'BUTTON' ||
        target.tagName === 'INPUT' ||
        target.closest('button, input')
      ) {
        return
      }

      // Record touch start position and time for tap detection
      const touch = e.touches[0]
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now(),
      }

      setIsLongPressing(false)
      longPressTimerRef.current = setTimeout(() => {
        setIsLongPressing(true)
        if (onLongPress) {
          onLongPress(id)
          // Add haptic feedback if available
          if (navigator.vibrate) {
            navigator.vibrate(50)
          }
        }
      }, delay)
    },
    [onLongPress, id, delay]
  )

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }

    touchStartRef.current = null
    setIsLongPressing(false)
  }, [])

  const handleTouchMove = useCallback(() => {
    // Cancel long-press if user starts dragging
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    setIsLongPressing(false)
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
      }
    }
  }, [])

  return {
    isLongPressing,
    handleTouchStart,
    handleTouchEnd,
    handleTouchMove,
  }
}
