import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { usePageZoomGuard } from '../usePageZoomGuard'

describe('usePageZoomGuard', () => {
  let viewportMeta: HTMLMetaElement

  beforeEach(() => {
    vi.restoreAllMocks()
    viewportMeta = document.createElement('meta')
    viewportMeta.name = 'viewport'
    viewportMeta.content = 'width=device-width, initial-scale=1.0'
    document.head.appendChild(viewportMeta)
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: { scale: 1 },
    })
  })

  afterEach(() => {
    viewportMeta.remove()
  })

  it('locks page scale while enabled and restores the previous viewport policy', () => {
    const { unmount } = renderHook(() => usePageZoomGuard(true))

    expect(viewportMeta.content).toContain('maximum-scale=1')
    expect(viewportMeta.content).toContain('user-scalable=no')

    unmount()
    expect(viewportMeta.content).toBe('width=device-width, initial-scale=1.0')
  })

  it('blocks browser zoom keyboard shortcuts when enabled and page is at 100%', () => {
    renderHook(() => usePageZoomGuard(true))

    const event = new KeyboardEvent('keydown', {
      key: '=',
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    })

    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('allows native zoom-out keyboard shortcut when page zoom is above 100%', () => {
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: { scale: 1.5 },
    })
    renderHook(() => usePageZoomGuard(true))

    const event = new KeyboardEvent('keydown', {
      key: '-',
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    })

    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })

  it('still blocks zoom-in keyboard shortcuts when page zoom is above 100%', () => {
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: { scale: 1.5 },
    })
    renderHook(() => usePageZoomGuard(true))

    const event = new KeyboardEvent('keydown', {
      key: '=',
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    })

    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('always allows browser reset zoom shortcut (ctrl/cmd+0)', () => {
    renderHook(() => usePageZoomGuard(true))

    const event = new KeyboardEvent('keydown', {
      key: '0',
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    })

    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })
})
