import { renderHook, act } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { createStrictMockNode } from '../../__tests__/testUtils'
import { useNodeHandlers } from '../useNodeHandlers'

import type { GraphDocument } from '../../../modules/diagram/domain/models/GraphDocument'

// Mock useReactFlow
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    useReactFlow: () => ({
      screenToFlowPosition: (pos: { x: number; y: number }) => pos,
    }),
  }
})

describe('useNodeHandlers', () => {
  let mockDoc: Partial<GraphDocument>
  let mockAddNode: (node: any) => void
  let mockRemoveNode: (nodeId: string) => void
  let mockRemoveNodes: (nodeIds: string[]) => void
  let mockAddEdge: (sourceId: string, targetId: string) => void

  beforeEach(() => {
    mockAddNode = vi.fn()
    mockRemoveNode = vi.fn()
    mockRemoveNodes = vi.fn()
    mockAddEdge = vi.fn()

    mockDoc = {
      nodes: [
        {
          id: { toString: () => '1' },
          position: { x: 100, y: 100 },
        } as unknown as import('../../../modules/diagram/domain/models/Node').Node,
      ],
    } as Partial<GraphDocument>
  })

  it('should add node at screen center', () => {
    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          domainAddNode: mockAddNode,
          domainRemoveNode: mockRemoveNode,
          domainRemoveNodes: mockRemoveNodes,
          domainAddEdge: mockAddEdge,
          rfNodes: [],
        }),
      { wrapper: ReactFlowProvider }
    )

    act(() => {
      result.current.handleAddNode('service')
    })

    expect(mockAddNode).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'service',
        label: 'service',
      })
    )
  })

  it('should delete selected nodes', () => {
    const rfNodes = [
      createStrictMockNode({ id: '1', selected: true }),
      createStrictMockNode({ id: '2', selected: false }),
      createStrictMockNode({ id: '3', selected: true }),
    ]

    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          domainAddNode: mockAddNode,
          domainRemoveNode: mockRemoveNode,
          domainRemoveNodes: mockRemoveNodes,
          domainAddEdge: mockAddEdge,
          rfNodes,
        }),
      { wrapper: ReactFlowProvider }
    )

    act(() => {
      result.current.handleDeleteSelection()
    })

    expect(mockRemoveNodes).toHaveBeenCalledWith(['1', '3'])
  })

  it('should calculate selection count', () => {
    const rfNodes = [
      createStrictMockNode({ id: '1', selected: true }),
      createStrictMockNode({ id: '2', selected: false }),
      createStrictMockNode({ id: '3', selected: true }),
    ]

    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          domainAddNode: mockAddNode,
          domainRemoveNode: mockRemoveNode,
          domainRemoveNodes: mockRemoveNodes,
          domainAddEdge: mockAddEdge,
          rfNodes,
        }),
      { wrapper: ReactFlowProvider }
    )

    expect(result.current.selectionCount).toBe(2)
  })
})
