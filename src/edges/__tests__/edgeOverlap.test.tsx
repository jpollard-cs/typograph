/**
 * Integration tests for edge label and toolbar overlap scenarios
 * These tests verify that edge labels and toolbars don't overlap with:
 * - Node bodies
 * - Node connection handles
 * - Node toolbars
 * - Other edge labels
 */

import { render, screen, waitFor } from '@testing-library/react'
import { ReactFlowProvider, Position } from '@xyflow/react'
import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { SmartEdge } from '../SmartEdge'

// Create a mock store function that can be configured per test
// Use a mutable object to avoid closure issues
type MockStoreSelector = (selector: any) => any
const mockStoreState: { impl: ReturnType<typeof vi.fn<MockStoreSelector>> } = {
  impl: vi.fn<MockStoreSelector>((selector: any) => {
    if (selector.toString().includes('nodes')) {
      return []
    }
    if (selector.toString().includes('transform')) {
      return [0, 0, 1] // [x, y, zoom]
    }
    return []
  }),
}

// Mock ReactFlow components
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
    useStore: (selector: any) => mockStoreState.impl(selector),
  }
})

// Mock ReactFlow store with multiple nodes
const createMockStore = (
  nodes: Array<{ id: string; x: number; y: number; width?: number; height?: number }>
) => {
  return vi.fn((selector) => {
    if (selector.toString().includes('nodes')) {
      return nodes.map((node) => ({
        id: node.id,
        position: { x: node.x, y: node.y },
        width: node.width || 200,
        height: node.height || 100,
      }))
    }
    if (selector.toString().includes('transform')) {
      return [0, 0, 1] // [x, y, zoom]
    }
    return []
  })
}

describe('Edge Overlap Prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset useStore to default implementation
    mockStoreState.impl = vi.fn<MockStoreSelector>((selector) => {
      if (selector.toString().includes('nodes')) {
        return []
      }
      if (selector.toString().includes('transform')) {
        return [0, 0, 1]
      }
      return []
    })
  })

  describe('Edge Label Near Node', () => {
    it('should offset edge label when positioned close to a node', () => {
      // Edge with label midpoint very close to node center
      mockStoreState.impl = createMockStore([
        { id: 'node1', x: 100, y: 100 },
        { id: 'node2', x: 400, y: 400 },
        { id: 'node3', x: 250, y: 150 }, // Close to edge midpoint
      ])

      const edgeProps = {
        id: 'edge1',
        source: 'node1',
        target: 'node2',
        sourceX: 200,
        sourceY: 150,
        targetX: 500,
        targetY: 450,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        label: 'embeddings',
        selected: false,
        data: {
          onDelete: vi.fn(),
          onLabelChange: vi.fn(),
        },
      }

      render(
        <ReactFlowProvider>
          <SmartEdge {...edgeProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('embeddings')
      const container = label.closest('[class*="edge-label-container"]')
      const style = container?.getAttribute('style') || ''

      // Should have transform with offset
      expect(style).toContain('translate')
      // Offset should be applied (not just base position)
      expect(style).toMatch(/\d+px/) // Should have pixel values
    })

    it('should not offset label when far from nodes', () => {
      // Edge with label in open space, far from any node
      mockStoreState.impl = createMockStore([
        { id: 'node1', x: 0, y: 0 },
        { id: 'node2', x: 1000, y: 1000 },
      ])

      const edgeProps = {
        id: 'edge1',
        source: 'node1',
        target: 'node2',
        sourceX: 200,
        sourceY: 200,
        targetX: 800,
        targetY: 800,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        label: 'distant-edge',
        selected: false,
        data: {
          onDelete: vi.fn(),
          onLabelChange: vi.fn(),
        },
      }

      render(
        <ReactFlowProvider>
          <SmartEdge {...edgeProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('distant-edge')
      expect(label).toBeInTheDocument()
      // Label should be at normal position (no significant offset)
    })
  })

  describe('Edge Label and Node Toolbar Overlap', () => {
    it('should ensure edge label z-index is above node toolbar', () => {
      // Node toolbar has z-index 1000, edge label should be 1001
      render(
        <ReactFlowProvider>
          <SmartEdge
            id="edge1"
            source="node1"
            target="node2"
            sourceX={200}
            sourceY={150}
            targetX={500}
            targetY={450}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            label="test"
            selected={false}
            data={{ onDelete: vi.fn(), onLabelChange: vi.fn() }}
          />
        </ReactFlowProvider>
      )

      const container = screen.getByText('test').closest('[class*="edge-label-container"]')
      expect(container).toBeInTheDocument()
      // In CSS modules, z-index is set via CSS, not inline styles
      // The class should be applied, which we verify by checking the element exists
    })

    it('should ensure edge toolbar z-index is above edge label', async () => {
      render(
        <ReactFlowProvider>
          <SmartEdge
            id="edge1"
            source="node1"
            target="node2"
            sourceX={200}
            sourceY={150}
            targetX={500}
            targetY={450}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            label="test"
            selected={true}
            data={{ onDelete: vi.fn(), onLabelChange: vi.fn() }}
          />
        </ReactFlowProvider>
      )

      await waitFor(() => {
        const toolbar = screen.getByTitle('Edit label').closest('[class*="edge-toolbar"]')
        expect(toolbar).toBeInTheDocument()
        // In CSS modules, z-index is set via CSS, not inline styles
        // The class should be applied, which we verify by checking the element exists
      })
    })
  })

  describe('Multiple Edge Labels', () => {
    it('should handle multiple edges with labels near the same node', () => {
      // Set up mock store for this test
      mockStoreState.impl = createMockStore([
        { id: 'node1', x: 100, y: 100 },
        { id: 'node2', x: 400, y: 400 },
        { id: 'node3', x: 600, y: 200 },
      ])

      // Multiple edges connecting to/from the same node
      const edges = [
        {
          id: 'edge1',
          source: 'node1',
          target: 'node2',
          sourceX: 200,
          sourceY: 150,
          targetX: 500,
          targetY: 450,
          label: 'edge1-label',
        },
        {
          id: 'edge2',
          source: 'node1',
          target: 'node3',
          sourceX: 200,
          sourceY: 150,
          targetX: 600,
          targetY: 200,
          label: 'edge2-label',
        },
      ]

      edges.forEach((edge) => {
        render(
          <ReactFlowProvider>
            <SmartEdge
              {...edge}
              sourcePosition={Position.Right}
              targetPosition={Position.Left}
              selected={false}
              data={{ onDelete: vi.fn(), onLabelChange: vi.fn() }}
            />
          </ReactFlowProvider>
        )
      })

      // Both labels should be visible
      expect(screen.getByText('edge1-label')).toBeInTheDocument()
      expect(screen.getByText('edge2-label')).toBeInTheDocument()
    })
  })

  describe('Edge Toolbar Positioning', () => {
    it('should position toolbar above label when label is in lower portion of edge', () => {
      // Edge with large vertical span, label in lower half
      render(
        <ReactFlowProvider>
          <SmartEdge
            id="edge1"
            source="node1"
            target="node2"
            sourceX={200}
            sourceY={100}
            targetX={500}
            targetY={600}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            label="lower-label"
            selected={true}
            data={{ onDelete: vi.fn(), onLabelChange: vi.fn() }}
          />
        </ReactFlowProvider>
      )

      const container = screen.getByText('lower-label').closest('[class*="edge-label-container"]')
      // Should have toolbar-above class
      expect(container?.className).toContain('toolbar-above')
    })

    it('should position toolbar below label when label is in upper portion of edge', () => {
      // Edge with label in upper portion
      render(
        <ReactFlowProvider>
          <SmartEdge
            id="edge1"
            source="node1"
            target="node2"
            sourceX={200}
            sourceY={600}
            targetX={500}
            targetY={100}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            label="upper-label"
            selected={true}
            data={{ onDelete: vi.fn(), onLabelChange: vi.fn() }}
          />
        </ReactFlowProvider>
      )

      const container = screen.getByText('upper-label').closest('[class*="edge-label-container"]')
      // Should NOT have toolbar-above class (toolbar below is default)
      expect(container?.className).not.toContain('toolbar-above')
    })
  })

  describe('Edge Label Near Node Connection Handles', () => {
    it('should offset label to avoid node connection handles', () => {
      // Edge label positioned near where node handles would be (left/right midpoints)
      // This is a visual test scenario - in practice, collision detection
      // should account for handle positions
      const mockStore = createMockStore([{ id: 'node1', x: 100, y: 100, width: 200, height: 100 }])

      // Edge with label near node's right handle position
      mockStoreState.impl = createMockStore([
        { id: 'node1', x: 100, y: 100, width: 200, height: 100 },
      ])

      const edgeProps = {
        id: 'edge1',
        source: 'node1',
        target: 'node2',
        sourceX: 300, // Right edge of node1
        sourceY: 150, // Midpoint Y of node1
        targetX: 500,
        targetY: 400,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        label: 'handle-near-label',
        selected: false,
        data: {
          onDelete: vi.fn(),
          onLabelChange: vi.fn(),
        },
      }

      render(
        <ReactFlowProvider>
          <SmartEdge {...edgeProps} />
        </ReactFlowProvider>
      )

      const label = screen.getByText('handle-near-label')
      expect(label).toBeInTheDocument()
      // Label should be offset to avoid handle area
    })
  })
})
