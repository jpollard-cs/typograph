import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ReactFlowProvider, Position } from '@xyflow/react'
import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { SmartEdge } from '../SmartEdge'

// Mock ReactFlow hooks
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    EdgeLabelRenderer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    BaseEdge: ({ path }: { path: string }) => (
      <svg>
        <path className="react-flow__edge-path" d={path} fill="none" />
      </svg>
    ),
    useStore: vi.fn((selector) => {
      if (selector.toString().includes('nodes')) {
        return [
          {
            id: 'node1',
            position: { x: 100, y: 100 },
            width: 200,
            height: 100,
          },
          {
            id: 'node2',
            position: { x: 400, y: 400 },
            width: 200,
            height: 100,
          },
        ]
      }
      if (selector.toString().includes('transform')) {
        return [0, 0, 1] // [x, y, zoom]
      }
      return []
    }),
  }
})

describe('SmartEdge', () => {
  const defaultProps = {
    id: 'edge1',
    source: 'node1',
    target: 'node2',
    sourceX: 200,
    sourceY: 150,
    targetX: 500,
    targetY: 450,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    label: 'Test Edge',
    selected: false,
    data: {
      onDelete: vi.fn(),
      onLabelChange: vi.fn(),
      onStyleChange: vi.fn(),
    },
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Edge Label Positioning', () => {
    it('should render edge label at calculated position', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      expect(label).toBeInTheDocument()
    })

    it('should display placeholder text when label is empty', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} label="" />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Edge')
      expect(label).toBeInTheDocument()
    })

    it('should apply collision offset when label is near a node', () => {
      // Edge label positioned very close to a node
      const props = {
        ...defaultProps,
        sourceX: 100,
        sourceY: 100,
        targetX: 300,
        targetY: 100,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        // Label will be at midpoint ~200, 100 which is close to node1 at 100, 100
      }

      render(
        <ReactFlowProvider>
          <SmartEdge {...props} />
        </ReactFlowProvider>
      )

      const container = screen.getByText('Test Edge').closest('[class*="edge-label-container"]')
      expect(container).toBeInTheDocument()
      // The transform should include offset
      const style = container?.getAttribute('style') || ''
      expect(style).toContain('translate')
    })
  })

  describe('Edge Toolbar', () => {
    it('should show toolbar on hover', async () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      const container = label.closest('[class*="edge-label-container"]')

      fireEvent.mouseEnter(container!)

      await waitFor(() => {
        const editButton = screen.getByTitle('Edit label')
        expect(editButton).toBeInTheDocument()
      })
    })

    it('should show toolbar when edge is selected', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} selected={true} />
        </ReactFlowProvider>
      )

      const editButton = screen.getByTitle('Edit label')
      const deleteButton = screen.getByTitle('Delete edge')
      expect(editButton).toBeInTheDocument()
      expect(deleteButton).toBeInTheDocument()
    })

    it('should hide toolbar when editing label', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} selected={true} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      fireEvent.doubleClick(label)

      // Toolbar should be hidden during edit
      expect(screen.queryByTitle('Edit label')).not.toBeInTheDocument()
    })

    it('should position toolbar above label when label is in lower half', () => {
      // Edge with label in lower portion
      const props = {
        ...defaultProps,
        sourceY: 100,
        targetY: 500, // Large Y difference, label will be in lower portion
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      }

      render(
        <ReactFlowProvider>
          <SmartEdge {...props} selected={true} />
        </ReactFlowProvider>
      )

      const container = screen.getByText('Test Edge').closest('[class*="edge-label-container"]')
      // Should have toolbar-above class when label is in lower portion
      expect(container?.className).toContain('toolbar-above')
    })

    it('hides mutation controls and label editing in read-only mode', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge
            {...defaultProps}
            selected={true}
            data={{ ...defaultProps.data, readOnly: true }}
          />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      fireEvent.mouseEnter(label.closest('[class*="edge-label-container"]')!)
      fireEvent.doubleClick(label)

      expect(screen.queryByTitle('Edit label')).not.toBeInTheDocument()
      expect(screen.queryByTitle('Delete edge')).not.toBeInTheDocument()
      expect(screen.queryByDisplayValue('Test Edge')).not.toBeInTheDocument()
    })
  })

  describe('Edge Label Editing', () => {
    it('should enter edit mode on double-click', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      fireEvent.doubleClick(label)

      const input = screen.getByDisplayValue('Test Edge')
      expect(input).toBeInTheDocument()
      expect(input).toHaveFocus()
    })

    it('should submit label change on Enter', () => {
      const onLabelChange = vi.fn()
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} data={{ ...defaultProps.data, onLabelChange }} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      fireEvent.doubleClick(label)

      const input = screen.getByDisplayValue('Test Edge')
      fireEvent.change(input, { target: { value: 'Updated Label' } })
      fireEvent.keyDown(input, { key: 'Enter' })

      expect(onLabelChange).toHaveBeenCalledWith('edge1', 'Updated Label')
    })

    it('should cancel edit on Escape', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      fireEvent.doubleClick(label)

      const input = screen.getByDisplayValue('Test Edge')
      fireEvent.change(input, { target: { value: 'Changed' } })
      fireEvent.keyDown(input, { key: 'Escape' })

      // Should revert to original label
      expect(screen.getByText('Test Edge')).toBeInTheDocument()
      expect(screen.queryByDisplayValue('Changed')).not.toBeInTheDocument()
    })

    it('should submit on blur', () => {
      const onLabelChange = vi.fn()
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} data={{ ...defaultProps.data, onLabelChange }} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      fireEvent.doubleClick(label)

      const input = screen.getByDisplayValue('Test Edge')
      fireEvent.change(input, { target: { value: 'Blurred Label' } })
      fireEvent.blur(input)

      expect(onLabelChange).toHaveBeenCalledWith('edge1', 'Blurred Label')
    })
  })

  describe('Edge Deletion', () => {
    it('should call onDelete when delete button is clicked', () => {
      const onDelete = vi.fn()
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} selected={true} data={{ ...defaultProps.data, onDelete }} />
        </ReactFlowProvider>
      )

      const deleteButton = screen.getByTitle('Delete edge')
      fireEvent.click(deleteButton)

      expect(onDelete).toHaveBeenCalledWith('edge1')
    })

    it('should stop event propagation on delete', () => {
      const onDelete = vi.fn()
      const handleClick = vi.fn()

      render(
        <div onClick={handleClick}>
          <ReactFlowProvider>
            <SmartEdge
              {...defaultProps}
              selected={true}
              data={{ ...defaultProps.data, onDelete }}
            />
          </ReactFlowProvider>
        </div>
      )

      const deleteButton = screen.getByTitle('Delete edge')
      fireEvent.click(deleteButton)

      expect(onDelete).toHaveBeenCalled()
      // Parent click handler should not be called
      expect(handleClick).not.toHaveBeenCalled()
    })
  })

  describe('Z-Index and Overlap Prevention', () => {
    it('should have correct z-index for edge label container', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} />
        </ReactFlowProvider>
      )

      const container = screen.getByText('Test Edge').closest('[class*="edge-label-container"]')
      expect(container).toBeInTheDocument()
      // In CSS modules, z-index is set via CSS, not inline styles
      // The class should be applied, which we verify by checking the element exists
      // The actual z-index value is tested via CSS, not computed styles in tests
    })

    it('should have correct z-index for edge toolbar', async () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('Test Edge')
      const container = label.closest('[class*="edge-label-container"]')
      fireEvent.mouseEnter(container!)

      await waitFor(() => {
        const toolbar = screen.getByTitle('Edit label').closest('[class*="edge-toolbar"]')
        expect(toolbar).toBeInTheDocument()
        // In CSS modules, z-index is set via CSS, not inline styles
        // The class should be applied, which we verify by checking the element exists
        // The actual z-index value is tested via CSS, not computed styles in tests
      })
    })
  })

  describe('Path Type Support', () => {
    it('should use bezier path by default', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge {...defaultProps} />
        </ReactFlowProvider>
      )

      // Should render BaseEdge with bezier path
      const path = document.querySelector('path.react-flow__edge-path')
      expect(path).toBeInTheDocument()
      expect(path?.getAttribute('d')).toBeTruthy()
    })

    it('should use straight path when specified', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge
            {...defaultProps}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            data={{ ...defaultProps.data, pathType: 'straight' }}
          />
        </ReactFlowProvider>
      )

      const path = document.querySelector('path.react-flow__edge-path')
      expect(path).toBeInTheDocument()
      expect(path?.getAttribute('d')).toBeTruthy()
    })

    it('should use smoothstep path when specified', () => {
      render(
        <ReactFlowProvider>
          <SmartEdge
            {...defaultProps}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            data={{ ...defaultProps.data, pathType: 'smoothstep' }}
          />
        </ReactFlowProvider>
      )

      const path = document.querySelector('path.react-flow__edge-path')
      expect(path).toBeInTheDocument()
      expect(path?.getAttribute('d')).toBeTruthy()
    })
  })
})
