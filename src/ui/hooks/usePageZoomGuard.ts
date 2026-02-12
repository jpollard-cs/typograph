import { useEffect } from 'react'

function isAllowedZoomSurface(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(
    target.closest('.react-flow') ||
    target.closest('.mermaid-viewport') ||
    target.closest('[data-allow-browser-zoom="true"]')
  )
}

function isZoomShortcut(event: KeyboardEvent): boolean {
  if (!event.ctrlKey && !event.metaKey) return false
  const key = event.key
  return key === '+' || key === '=' || key === '-' || key === '_' || key === '0'
}

function isBrowserZoomedInForRecovery(): boolean {
  if (typeof window === 'undefined') return false
  const scale = window.visualViewport?.scale
  return typeof scale === 'number' && Number.isFinite(scale) && scale > 1.01
}

export function usePageZoomGuard(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      // Failsafe: if browser page zoom is already >100%, allow native zoom shortcuts
      // so users can always recover (Cmd/Ctrl +/- or pinch) from a trapped view.
      if (isBrowserZoomedInForRecovery()) return
      // Keep events flowing to canvas/diagram components while disabling browser zoom.
      if (isAllowedZoomSurface(event.target)) {
        event.preventDefault()
        return
      }
      event.preventDefault()
    }

    const handleGesture = (event: Event) => {
      if (isBrowserZoomedInForRecovery()) return
      if (isAllowedZoomSurface(event.target)) {
        event.preventDefault()
        return
      }
      event.preventDefault()
    }

    const handlePinchTouch = (event: TouchEvent) => {
      if (event.touches.length <= 1) return
      if (isBrowserZoomedInForRecovery()) return
      if (isAllowedZoomSurface(event.target)) return
      event.preventDefault()
    }

    const handleKeydown = (event: KeyboardEvent) => {
      if (!isZoomShortcut(event)) return
      // Always allow browser "reset zoom" shortcut.
      if (event.key === '0') return
      if (isBrowserZoomedInForRecovery()) return
      event.preventDefault()
    }

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true })
    window.addEventListener('gesturestart', handleGesture as EventListener, { passive: false })
    window.addEventListener('gesturechange', handleGesture as EventListener, { passive: false })
    window.addEventListener('gestureend', handleGesture as EventListener, { passive: false })
    window.addEventListener('touchmove', handlePinchTouch, { passive: false, capture: true })
    window.addEventListener('keydown', handleKeydown, { capture: true })

    return () => {
      window.removeEventListener('wheel', handleWheel, { capture: true })
      window.removeEventListener('gesturestart', handleGesture as EventListener)
      window.removeEventListener('gesturechange', handleGesture as EventListener)
      window.removeEventListener('gestureend', handleGesture as EventListener)
      window.removeEventListener('touchmove', handlePinchTouch, { capture: true })
      window.removeEventListener('keydown', handleKeydown, { capture: true })
    }
  }, [enabled])
}
