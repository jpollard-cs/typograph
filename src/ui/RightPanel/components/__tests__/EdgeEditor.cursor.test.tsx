import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { EdgeEditor } from '../EdgeEditor'

vi.mock('../constants', () => ({
  INPUT_DEBOUNCE_DELAY: 300,
}))

describe('EdgeEditor - Cursor Position', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('maintains cursor position when typing in the middle of edge label', () => {
    const onChange = vi.fn()
    const edge = {
      id: 'edge-1',
      label: 'connects to',
      style: {},
    }

    render(<EdgeEditor edge={edge} onChange={onChange} />)

    const input = screen.getByDisplayValue('connects to') as HTMLInputElement

    // Position cursor after "connects" (position 8)
    input.focus()
    input.setSelectionRange(8, 8)

    // Type "X" at position 8
    fireEvent.change(input, { target: { value: 'connectsX to' } })
    input.setSelectionRange(9, 9)

    expect(input.value).toBe('connectsX to')

    // Fast-forward past debounce
    vi.advanceTimersByTime(300)

    // Cursor should NOT jump to end (position 12)
    expect(input.selectionStart).toBe(9)
  })

  it('preserves local value when parent re-renders during editing', () => {
    const onChange = vi.fn()
    const edge = {
      id: 'edge-1',
      label: 'original label',
      style: {},
    }

    const { rerender } = render(<EdgeEditor edge={edge} onChange={onChange} />)

    const input = screen.getByDisplayValue('original label') as HTMLInputElement

    // Start typing
    input.focus()
    input.setSelectionRange(8, 8)
    fireEvent.change(input, { target: { value: 'originalX label' } })
    input.setSelectionRange(9, 9)

    // Parent re-renders with old value (before debounce propagates change)
    rerender(<EdgeEditor edge={{ ...edge, label: 'original label' }} onChange={onChange} />)

    // Should preserve local value during editing
    expect(input.value).toBe('originalX label')
    expect(input.selectionStart).toBe(9)
  })
})
