import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { useLongPress } from '../useLongPress'

describe('useLongPress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should trigger onLongPress after delay', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() =>
      useLongPress({
        id: 'test-node',
        onLongPress,
        delay: 500,
      })
    )

    const mockEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      target: document.createElement('div'),
    } as any

    act(() => {
      result.current.handleTouchStart(mockEvent)
    })

    expect(result.current.isLongPressing).toBe(false)

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(result.current.isLongPressing).toBe(true)
    expect(onLongPress).toHaveBeenCalledWith('test-node')
  })

  it('should cancel long press on touch move', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() =>
      useLongPress({
        id: 'test-node',
        onLongPress,
      })
    )

    const mockEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      target: document.createElement('div'),
    } as any

    act(() => {
      result.current.handleTouchStart(mockEvent)
    })

    act(() => {
      result.current.handleTouchMove()
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('should not trigger on buttons', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() =>
      useLongPress({
        id: 'test-node',
        onLongPress,
      })
    )

    const button = document.createElement('button')
    const mockEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      target: button,
    } as any

    act(() => {
      result.current.handleTouchStart(mockEvent)
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('should cancel long press on touch end', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() =>
      useLongPress({
        id: 'test-node',
        onLongPress,
      })
    )

    const mockEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      target: document.createElement('div'),
    } as any

    const mockEndEvent = {
      changedTouches: [{ clientX: 100, clientY: 100 }],
    } as any

    act(() => {
      result.current.handleTouchStart(mockEvent)
    })

    act(() => {
      result.current.handleTouchEnd(mockEndEvent)
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(onLongPress).not.toHaveBeenCalled()
    expect(result.current.isLongPressing).toBe(false)
  })

  it('should cleanup timer on unmount', () => {
    const onLongPress = vi.fn()
    const { result, unmount } = renderHook(() =>
      useLongPress({
        id: 'test-node',
        onLongPress,
      })
    )

    const mockEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      target: document.createElement('div'),
    } as any

    act(() => {
      result.current.handleTouchStart(mockEvent)
    })

    unmount()

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('should not trigger on input elements', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() =>
      useLongPress({
        id: 'test-node',
        onLongPress,
      })
    )

    const input = document.createElement('input')
    const mockEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      target: input,
    } as any

    act(() => {
      result.current.handleTouchStart(mockEvent)
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('should use custom delay', () => {
    const onLongPress = vi.fn()
    const { result } = renderHook(() =>
      useLongPress({
        id: 'test-node',
        onLongPress,
        delay: 1000,
      })
    )

    const mockEvent = {
      touches: [{ clientX: 100, clientY: 100 }],
      target: document.createElement('div'),
    } as any

    act(() => {
      result.current.handleTouchStart(mockEvent)
    })

    // Should not trigger at 500ms
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(onLongPress).not.toHaveBeenCalled()

    // Should trigger at 1000ms
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(onLongPress).toHaveBeenCalledWith('test-node')
  })
})
