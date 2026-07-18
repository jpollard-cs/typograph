import { useEffect } from 'react'

const LOCKED_VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'

function isAllowedZoomSurface(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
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

function isBrowserZoomedIn(): boolean {
  if (typeof window === 'undefined') return false
  const scale = window.visualViewport?.scale
  return typeof scale === 'number' && Number.isFinite(scale) && scale > 1.01
}

function lockViewportScale(): () => void {
  const existingMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  const viewportMeta = existingMeta ?? document.createElement('meta')
  const previousContent = viewportMeta.getAttribute('content')

  if (!existingMeta) {
    viewportMeta.name = 'viewport'
    document.head.appendChild(viewportMeta)
  }

  viewportMeta.content = LOCKED_VIEWPORT_CONTENT

  return () => {
    if (!existingMeta) {
      viewportMeta.remove()
      return
    }

    if (previousContent === null) {
      viewportMeta.removeAttribute('content')
    } else {
      viewportMeta.content = previousContent
    }
  }
}

export function usePageZoomGuard(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    const unlockViewportScale = lockViewportScale()

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      // Preserve a one-way recovery path if the page was already magnified before this hook ran.
      if (isBrowserZoomedIn() && event.deltaY > 0) return
      event.preventDefault()
    }

    const handleGesture = (event: Event) => {
      event.preventDefault()
    }

    const handlePinchTouch = (event: TouchEvent) => {
      if (event.touches.length <= 1) return
      // React Flow handles its own pointer gestures; the viewport meta lock prevents those
      // gestures from magnifying the page at the same time.
      if (isAllowedZoomSurface(event.target)) return
      event.preventDefault()
    }

    const handleKeydown = (event: KeyboardEvent) => {
      if (!isZoomShortcut(event)) return
      // Always allow browser "reset zoom" shortcut.
      if (event.key === '0') return
      if (isBrowserZoomedIn() && (event.key === '-' || event.key === '_')) return
      event.preventDefault()
    }

    window.addEventListener('wheel', handleWheel, { passive: false, capture: true })
    window.addEventListener('gesturestart', handleGesture, { passive: false })
    window.addEventListener('gesturechange', handleGesture, { passive: false })
    window.addEventListener('gestureend', handleGesture, { passive: false })
    window.addEventListener('touchmove', handlePinchTouch, { passive: false, capture: true })
    window.addEventListener('keydown', handleKeydown, { capture: true })

    return () => {
      unlockViewportScale()
      window.removeEventListener('wheel', handleWheel, { capture: true })
      window.removeEventListener('gesturestart', handleGesture)
      window.removeEventListener('gesturechange', handleGesture)
      window.removeEventListener('gestureend', handleGesture)
      window.removeEventListener('touchmove', handlePinchTouch, { capture: true })
      window.removeEventListener('keydown', handleKeydown, { capture: true })
    }
  }, [enabled])
}
