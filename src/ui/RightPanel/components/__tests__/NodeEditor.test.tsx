import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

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
  theme: 'light',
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
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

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

  it('shows referenced graph controls when node has graphId', () => {
    const remoteRefNode: TGraphNode = {
      ...baseNode,
      data: {
        ...baseNode.data,
        graphId: 'remote-doc-1',
      },
    }

    renderEditor(remoteRefNode)

    expect(screen.getByText('Referenced Graph')).toBeInTheDocument()
    expect(screen.getByText('remote-doc-1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Referenced Graph' })).toBeInTheDocument()
  })

  it('keeps type editable for referenced nodes and shows remote hint', () => {
    const remoteRefNode: TGraphNode = {
      ...baseNode,
      data: {
        ...baseNode.data,
        graphId: 'remote-doc-locked',
      },
    }

    renderEditor(remoteRefNode)

    expect(screen.getByText(/Remote reference is active/i)).toBeInTheDocument()
    const typeSelect = screen.getByRole('combobox')
    expect(typeSelect).toHaveValue('service')

    fireEvent.change(typeSelect, { target: { value: 'group' } })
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

  it('navigates to referenced graph when open button is clicked', () => {
    const assignSpy = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    const remoteRefNode: TGraphNode = {
      ...baseNode,
      data: {
        ...baseNode.data,
        graphId: 'remote-doc-42',
      },
    }

    renderEditor(remoteRefNode)
    fireEvent.click(screen.getByRole('button', { name: 'Open Referenced Graph' }))

    expect(assignSpy).toHaveBeenCalledTimes(1)
    expect(assignSpy).toHaveBeenCalledWith(expect.stringContaining('doc=remote-doc-42'))
  })

  it('persists per-node description panel height changes', () => {
    renderEditor(baseNode)

    const resizeHandle = screen.getByRole('separator', { name: /resize description panel/i })
    fireEvent.keyDown(resizeHandle, { key: 'ArrowDown' })

    expect(mockOnChange).toHaveBeenCalledWith(
      'node-1',
      expect.objectContaining({
        data: expect.objectContaining({
          descriptionPanelHeight: 324,
        }),
      })
    )
  })

  it('uses theme override colors from node type styles', () => {
    const themedDoc = {
      ...mockDoc,
      theme: 'dark',
      configuration: {
        nodeTypes: [
          {
            type: 'service',
            label: 'Service',
            style: { bgColor: '#ffffff', textColor: '#111111' },
            themeStyles: {
              dark: { bgColor: '#111827', textColor: '#f9fafb' },
            },
          },
          { type: 'group', label: 'Group' },
        ],
      },
    }

    const { container } = render(
      <NodeEditor node={baseNode} onChange={mockOnChange} doc={themedDoc} />
    )
    const colorInputs = Array.from(container.querySelectorAll('input[type="color"]'))

    expect((colorInputs[0] as HTMLInputElement).value).toBe('#111827')
    expect((colorInputs[1] as HTMLInputElement).value).toBe('#f9fafb')
  })
})
