import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { usePageZoomGuard } from '../usePageZoomGuard'

describe('usePageZoomGuard', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: { scale: 1 },
    })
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
