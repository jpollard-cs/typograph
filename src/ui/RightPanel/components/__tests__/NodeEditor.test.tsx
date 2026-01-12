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
})
