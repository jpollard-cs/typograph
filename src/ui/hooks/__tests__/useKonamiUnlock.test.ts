import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useKonamiUnlock } from '../useKonamiUnlock'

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
]

function enterSequence(target: EventTarget = window) {
  for (const key of KONAMI_SEQUENCE) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  }
}

describe('useKonamiUnlock', () => {
  it('unlocks for the exact sequence without persisting across mounts', () => {
    const first = renderHook(() => useKonamiUnlock())

    act(() => enterSequence())
    expect(first.result.current).toBe(true)

    first.unmount()
    const second = renderHook(() => useKonamiUnlock())
    expect(second.result.current).toBe(false)
  })

  it('resets after a mismatch and recognizes a fresh sequence', () => {
    const { result } = renderHook(() => useKonamiUnlock())

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      enterSequence()
    })

    expect(result.current).toBe(true)
  })

  it('ignores sequences entered in editable controls', () => {
    const { result } = renderHook(() => useKonamiUnlock())
    const input = document.createElement('input')
    document.body.appendChild(input)

    act(() => enterSequence(input))
    expect(result.current).toBe(false)

    input.remove()
  })

  it.each(['shiftKey', 'ctrlKey', 'altKey', 'metaKey'] as const)(
    'does not advance the sequence for %s events',
    (modifier) => {
      const { result } = renderHook(() => useKonamiUnlock())

      act(() => {
        for (const key of KONAMI_SEQUENCE.slice(0, -1)) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key }))
        }
        window.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: KONAMI_SEQUENCE.at(-1),
            [modifier]: true,
          })
        )
      })
      expect(result.current).toBe(false)

      act(() => enterSequence())
      expect(result.current).toBe(true)
    }
  )
})
