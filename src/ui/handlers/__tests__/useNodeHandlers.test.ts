import { renderHook, act } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useNodeHandlers } from '../useNodeHandlers'

import type { GraphDocument } from '../../../modules/diagram/domain/models/GraphDocument'

// Mock useReactFlow
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    useReactFlow: () => ({
      screenToFlowPosition: (pos: { x: number; y: number }) => pos,
      getIntersectingNodes: () => [],
    }),
  }
})

describe('useNodeHandlers', () => {
  let mockDoc: Partial<GraphDocument>
  let mockAddNode: ReturnType<typeof vi.fn>
  let mockRemoveNode: ReturnType<typeof vi.fn>
  let mockRemoveNodes: ReturnType<typeof vi.fn>
  let mockAddEdge: ReturnType<typeof vi.fn>
  let mockUpdateNode: ReturnType<typeof vi.fn>

  beforeEach(() => {
    mockAddNode = vi.fn().mockReturnValue(true)
    mockRemoveNode = vi.fn()
    mockRemoveNodes = vi.fn()
    mockAddEdge = vi.fn()
    mockUpdateNode = vi.fn()

    mockDoc = {
      nodes: [
        {
          id: { toString: () => '1' },
          position: { x: 100, y: 100 },
        } as any,
      ],
    } as Partial<GraphDocument>
  })

  it('should add node at screen center', () => {
    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          addNode: mockAddNode as any,
          removeNode: mockRemoveNode as any,
          removeNodes: mockRemoveNodes as any,
          updateNode: mockUpdateNode as any,
          addEdge: mockAddEdge as any,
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
      { id: '1', selected: true, position: { x: 0, y: 0 }, data: {} },
      { id: '2', selected: false, position: { x: 0, y: 0 }, data: {} },
      { id: '3', selected: true, position: { x: 0, y: 0 }, data: {} },
    ] as any

    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          addNode: mockAddNode as any,
          removeNode: mockRemoveNode as any,
          removeNodes: mockRemoveNodes as any,
          updateNode: mockUpdateNode as any,
          addEdge: mockAddEdge as any,
          rfNodes,
        }),
      { wrapper: ReactFlowProvider }
    )

    act(() => {
      result.current.handleDeleteSelection()
    })

    expect(mockRemoveNodes).toHaveBeenCalledWith(['1', '3'])
  })

  it('should rescue children when a group is deleted (Ungroup on Delete)', () => {
    // Parent at (100, 100)
    // Child at (20, 20) relative to parent (Absolute: 120, 120)
    const rfNodes = [
      { id: 'grandparent', selected: false, position: { x: 50, y: 50 }, data: {} },
      {
        id: 'parent',
        selected: true,
        parentId: 'grandparent',
        position: { x: 100, y: 100 },
        data: {},
        type: 'group',
      },
      { id: 'child', selected: false, parentId: 'parent', position: { x: 20, y: 20 }, data: {} },
    ] as any

    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          addNode: mockAddNode as any,
          removeNode: mockRemoveNode as any,
          removeNodes: mockRemoveNodes as any,
          updateNode: mockUpdateNode as any,
          addEdge: mockAddEdge as any,
          rfNodes,
        }),
      { wrapper: ReactFlowProvider }
    )

    act(() => {
      result.current.handleDeleteSelection()
    })

    // Parent is deleted
    expect(mockRemoveNodes).toHaveBeenCalledWith(['parent'])

    // Child is rescued to grandparent
    // Absolute position of child was: parent(100+50) + child(20) = 170 in x
    // Absolute position of grandparent: 50 in x
    // New relative position: 170 - 50 = 120
    expect(mockUpdateNode).toHaveBeenCalledWith('child', {
      parentId: 'grandparent',
      position: { x: 120, y: 120 },
    })
  })

  it('should calculate selection count', () => {
    const rfNodes = [
      { id: '1', selected: true, position: { x: 0, y: 0 }, data: {} },
      { id: '2', selected: false, position: { x: 0, y: 0 }, data: {} },
      { id: '3', selected: true, position: { x: 0, y: 0 }, data: {} },
    ] as any

    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          addNode: mockAddNode as any,
          removeNode: mockRemoveNode as any,
          removeNodes: mockRemoveNodes as any,
          updateNode: mockUpdateNode as any,
          addEdge: mockAddEdge as any,
          rfNodes,
        }),
      { wrapper: ReactFlowProvider }
    )

    expect(result.current.selectionCount).toBe(2)
  })
})
