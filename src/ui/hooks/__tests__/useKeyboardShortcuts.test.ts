import { renderHook } from '@testing-library/react'
import { vi } from 'vitest'

import { useKeyboardShortcuts } from '../useKeyboardShortcuts'

describe('useKeyboardShortcuts', () => {
  const createKeyboardEvent = (
    key: string,
    options: Partial<KeyboardEvent> = {}
  ): KeyboardEvent => {
    return new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      ...options,
    })
  }

  it('calls onUndo when Ctrl+Z is pressed', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const onCancelGroup = vi.fn()

    renderHook(() => useKeyboardShortcuts({ onUndo, onRedo, onCancelGroup, groupMode: false }))

    window.dispatchEvent(createKeyboardEvent('z', { ctrlKey: true }))

    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(onRedo).not.toHaveBeenCalled()
  })

  it('calls onUndo when Cmd+Z is pressed (Mac)', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const onCancelGroup = vi.fn()

    renderHook(() => useKeyboardShortcuts({ onUndo, onRedo, onCancelGroup, groupMode: false }))

    window.dispatchEvent(createKeyboardEvent('z', { metaKey: true }))

    expect(onUndo).toHaveBeenCalledTimes(1)
  })

  it('calls onRedo when Ctrl+Shift+Z is pressed', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const onCancelGroup = vi.fn()

    renderHook(() => useKeyboardShortcuts({ onUndo, onRedo, onCancelGroup, groupMode: false }))

    window.dispatchEvent(createKeyboardEvent('z', { ctrlKey: true, shiftKey: true }))

    expect(onRedo).toHaveBeenCalledTimes(1)
  })

  it('calls onRedo when Ctrl+Y is pressed', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const onCancelGroup = vi.fn()

    renderHook(() => useKeyboardShortcuts({ onUndo, onRedo, onCancelGroup, groupMode: false }))

    window.dispatchEvent(createKeyboardEvent('y', { ctrlKey: true }))

    expect(onRedo).toHaveBeenCalledTimes(1)
  })

  it('calls onCancelGroup when Escape is pressed during groupMode', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const onCancelGroup = vi.fn()

    renderHook(() => useKeyboardShortcuts({ onUndo, onRedo, onCancelGroup, groupMode: true }))

    window.dispatchEvent(createKeyboardEvent('Escape'))

    expect(onCancelGroup).toHaveBeenCalledTimes(1)
  })

  it('does NOT call onCancelGroup when Escape is pressed and groupMode is false', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const onCancelGroup = vi.fn()

    renderHook(() => useKeyboardShortcuts({ onUndo, onRedo, onCancelGroup, groupMode: false }))

    window.dispatchEvent(createKeyboardEvent('Escape'))

    expect(onCancelGroup).not.toHaveBeenCalled()
  })

  it('cleans up event listener on unmount', () => {
    const onUndo = vi.fn()
    const onRedo = vi.fn()
    const onCancelGroup = vi.fn()

    const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener')

    const { unmount } = renderHook(() =>
      useKeyboardShortcuts({ onUndo, onRedo, onCancelGroup, groupMode: false })
    )

    unmount()

    expect(removeEventListenerSpy).toHaveBeenCalledWith('keydown', expect.any(Function))
    removeEventListenerSpy.mockRestore()
  })
})
