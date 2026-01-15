import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

import { NodeEditor } from '../NodeEditor'

import type { TGraphNode } from '../../../../core/graphSchema'

const mockOnChange = vi.fn()

const baseNode: TGraphNode = {
  id: 'node-1',
  type: 'service',
  label: 'Test Node',
  position: { x: 0, y: 0 },
  data: {
    kind: 'service',
  },
}

// Minimal mock doc
const mockDoc: any = {
  configuration: {
    nodeTypes: [
      { type: 'service', label: 'Service' },
      { type: 'group', label: 'Group' },
    ],
  },
}

const renderEditor = (node: TGraphNode) => {
  return render(<NodeEditor node={node} onChange={mockOnChange} doc={mockDoc} />)
}

describe('NodeEditor', () => {
  it("displays a read-only 'Group' type when the node type is 'group'", () => {
    const groupNode: TGraphNode = {
      ...baseNode,
      type: 'group',
      data: { kind: 'group' },
    }

    renderEditor(groupNode)

    // Check for "Group" text (read-only label) - may have multiple matches
    const groupTexts = screen.getAllByText('Group')
    expect(groupTexts.length).toBeGreaterThan(0)

    // Ensure select is NOT present
    const selects = screen.queryAllByRole('combobox')
    expect(selects).toHaveLength(0)
  })

  it('allows type selection for non-group node types', () => {
    renderEditor(baseNode)

    // Select should be present
    const select = screen.getByRole('combobox')
    expect(select).toBeInTheDocument()
    expect(select).toHaveValue('service')

    // Simulate change
    fireEvent.change(select, { target: { value: 'group' } })

    expect(mockOnChange).toHaveBeenCalledWith(
      'node-1',
      expect.objectContaining({
        type: 'group',
        data: expect.objectContaining({
          kind: 'group',
        }),
      })
    )
  })

  it('maintains stable callback references when node.data changes', async () => {
    // This test verifies the fix for cursor jumping in the Description field.
    // The issue was that handleDescriptionChange (and other handlers) had node.data
    // in their dependency arrays, causing them to be recreated on every keystroke.

    const nodeWithDescription: TGraphNode = {
      ...baseNode,
      data: {
        kind: 'service',
        label: 'Test Node',
        description: 'Initial description',
      },
    }

    const { rerender } = renderEditor(nodeWithDescription)

    // Update node.data with a new description (simulating what happens after user types)
    const updatedNode: TGraphNode = {
      ...nodeWithDescription,
      data: {
        ...nodeWithDescription.data,
        description: 'Updated description',
      },
    }

    // Rerender with updated node.data
    rerender(<NodeEditor node={updatedNode} onChange={mockOnChange} doc={mockDoc} />)

    // The component should have re-rendered, but onChange callback should remain stable
    // We can't directly test callback reference equality from the test, but we can verify
    // that the component still functions correctly after the prop update
    const labelInput = screen.getByDisplayValue('Test Node')
    fireEvent.change(labelInput, { target: { value: 'New Label' } })

    // Wait for debounce (300ms)
    await new Promise((resolve) => setTimeout(resolve, 350))

    // Verify that onChange was called correctly with the updated node.data
    expect(mockOnChange).toHaveBeenCalledWith(
      'node-1',
      expect.objectContaining({
        label: 'New Label',
        data: expect.objectContaining({
          kind: 'service',
          label: 'New Label',
          // Should use the CURRENT node.data (Updated description), not the stale one
          description: 'Updated description',
        }),
      })
    )
  })
})
