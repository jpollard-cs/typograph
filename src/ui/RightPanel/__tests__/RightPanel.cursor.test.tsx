import { render, screen, fireEvent } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { RightPanel } from '../index'

import type { TGraphDoc } from '../../../core/graphSchema'

vi.mock('../components/constants', () => ({
  INPUT_DEBOUNCE_DELAY: 300,
}))

const mockDoc: TGraphDoc = {
  kind: 'orchestrator.graph' as const,
  title: 'My Diagram',
  theme: 'light' as const,
  version: '1.0.0',
  snapshot: { nodes: [], edges: [] },
  events: [],
  configuration: { nodeTypes: [] },
}

const renderRightPanel = (props = {}) => {
  return render(
    <ReactFlowProvider>
      <RightPanel
        doc={mockDoc}
        onTitleChange={() => {}}
        nodes={[]}
        edges={[]}
        onNodeChange={() => {}}
        onEdgeChange={() => {}}
        onAddType={() => {}}
        onDeleteType={() => {}}
        desktopPanelMode="quarter"
        {...props}
      />
    </ReactFlowProvider>
  )
}

describe('RightPanel - Document Title Cursor Position', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('maintains cursor position when typing in middle of document title', () => {
    const onTitleChange = vi.fn()
    renderRightPanel({ onTitleChange })

    const input = screen.getByDisplayValue('My Diagram') as HTMLInputElement

    // Position cursor after "My" (position 2)
    input.focus()
    input.setSelectionRange(2, 2)

    // Type "X"
    fireEvent.change(input, { target: { value: 'MyX Diagram' } })
    input.setSelectionRange(3, 3)

    expect(input.value).toBe('MyX Diagram')

    // Fast-forward past debounce
    vi.advanceTimersByTime(300)

    // Cursor should stay at position 3, not jump to end (11)
    expect(input.selectionStart).toBe(3)
  })

  it('preserves local title during rapid typing', () => {
    const onTitleChange = vi.fn()
    const { rerender } = renderRightPanel({ onTitleChange })

    const input = screen.getByDisplayValue('My Diagram') as HTMLInputElement

    // Start typing
    input.focus()
    input.setSelectionRange(2, 2)
    fireEvent.change(input, { target: { value: 'My1 Diagram' } })
    input.setSelectionRange(3, 3)

    vi.advanceTimersByTime(100) // Before debounce

    fireEvent.change(input, { target: { value: 'My12 Diagram' } })
    input.setSelectionRange(4, 4)

    // Parent re-renders with old doc (simulating React state update)
    const oldDoc: TGraphDoc = { ...mockDoc, title: 'My Diagram' }
    rerender(
      <ReactFlowProvider>
        <RightPanel
          doc={oldDoc} // Old title
          onTitleChange={onTitleChange}
          nodes={[]}
          edges={[]}
          onNodeChange={() => {}}
          onEdgeChange={() => {}}
          onAddType={() => {}}
          onDeleteType={() => {}}
          desktopPanelMode="quarter"
        />
      </ReactFlowProvider>
    )

    // Should preserve local value during editing
    expect(input.value).toBe('My12 Diagram')
    expect(input.selectionStart).toBe(4)
  })
})
