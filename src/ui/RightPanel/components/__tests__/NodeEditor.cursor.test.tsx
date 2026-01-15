import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { NodeEditor } from '../NodeEditor'

// Mock the constants
vi.mock('../constants', () => ({
  INPUT_DEBOUNCE_DELAY: 300,
}))

const mockDoc: any = {
  configuration: {
    nodeTypes: [
      { type: 'service', label: 'Service', style: { bgColor: '#fff', textColor: '#000' } },
    ],
  },
}

describe('NodeEditor - Cursor Position', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('maintains cursor position when typing in the middle of node label', () => {
    const onChange = vi.fn()
    const node = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: 'HelloWorld' },
    }

    render(<NodeEditor node={node} onChange={onChange} doc={mockDoc} />)

    const input = screen.getByDisplayValue('HelloWorld') as HTMLInputElement

    // Position cursor after "Hello" (position 5)
    input.focus()
    input.setSelectionRange(5, 5)

    // Simulate typing "X" at position 5
    // The new value would be "HelloXWorld" with cursor at position 6
    fireEvent.change(input, { target: { value: 'HelloXWorld' } })

    // Manually set selection to where it should be after typing
    input.setSelectionRange(6, 6)

    // Verify the value updated correctly
    expect(input.value).toBe('HelloXWorld')

    // Fast-forward past debounce
    vi.advanceTimersByTime(300)

    // CRITICAL: After debounce and any re-renders, cursor should NOT jump to end
    // This is what we're testing - the cursor should stay at position 6, not jump to 11
    expect(input.selectionStart).toBe(6)
    expect(input.selectionEnd).toBe(6)
  })

  it('maintains cursor position through multiple rapid keystrokes', () => {
    const onChange = vi.fn()
    const node = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: 'ABCDEF' },
    }

    render(<NodeEditor node={node} onChange={onChange} doc={mockDoc} />)

    const input = screen.getByDisplayValue('ABCDEF') as HTMLInputElement

    // Position cursor after "ABC" (position 3)
    input.focus()
    input.setSelectionRange(3, 3)

    // Type "1"
    fireEvent.change(input, { target: { value: 'ABC1DEF' } })
    input.setSelectionRange(4, 4)
    expect(input.selectionStart).toBe(4)

    // Type "2" (before debounce fires)
    vi.advanceTimersByTime(100) // Only 100ms, debounce hasn't fired yet
    fireEvent.change(input, { target: { value: 'ABC12DEF' } })
    input.setSelectionRange(5, 5)
    expect(input.selectionStart).toBe(5)

    // Type "3"
    vi.advanceTimersByTime(100)
    fireEvent.change(input, { target: { value: 'ABC123DEF' } })
    input.setSelectionRange(6, 6)

    // Now let debounce fire
    vi.advanceTimersByTime(300)

    // Cursor should still be at position 6
    expect(input.value).toBe('ABC123DEF')
    expect(input.selectionStart).toBe(6)
  })

  it('does not reset cursor when parent re-renders during editing', () => {
    const onChange = vi.fn()
    const node = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: 'Original' },
    }

    const { rerender } = render(<NodeEditor node={node} onChange={onChange} doc={mockDoc} />)

    const input = screen.getByDisplayValue('Original') as HTMLInputElement

    // Start typing in the middle
    input.focus()
    input.setSelectionRange(4, 4) // After "Orig"
    fireEvent.change(input, { target: { value: 'OrigXinal' } })
    input.setSelectionRange(5, 5)

    // Simulate parent re-rendering with SAME node (object reference might change)
    const updatedNode = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: 'Original' }, // Still old value from parent
    }
    rerender(<NodeEditor node={updatedNode} onChange={onChange} doc={mockDoc} />)

    // Local value should be preserved (not overwritten by prop)
    expect(input.value).toBe('OrigXinal')
    // Cursor should still be at position 5
    expect(input.selectionStart).toBe(5)
  })

  it('syncs from props after editing is complete', () => {
    const onChange = vi.fn()
    const node = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: 'Initial' },
    }

    const { rerender } = render(<NodeEditor node={node} onChange={onChange} doc={mockDoc} />)

    const input = screen.getByDisplayValue('Initial') as HTMLInputElement

    // Type something
    input.focus()
    fireEvent.change(input, { target: { value: 'Changed' } })

    // Wait for debounce to complete (editing finished)
    vi.advanceTimersByTime(300)

    // Now if parent sends a new value, it SHOULD update
    const externallyUpdatedNode = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: 'ExternalUpdate' },
    }
    rerender(<NodeEditor node={externallyUpdatedNode} onChange={onChange} doc={mockDoc} />)

    expect(input.value).toBe('ExternalUpdate')
  })
})
