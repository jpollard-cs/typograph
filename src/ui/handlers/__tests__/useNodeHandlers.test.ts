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
    }),
  }
})

describe('useNodeHandlers', () => {
  let mockDoc: Partial<GraphDocument>
  let mockAddNode: ReturnType<typeof vi.fn>
  let mockRemoveNode: ReturnType<typeof vi.fn>
  let mockRemoveNodes: ReturnType<typeof vi.fn>
  let mockAddEdge: ReturnType<typeof vi.fn>

  beforeEach(() => {
    mockAddNode = vi.fn().mockReturnValue(true)
    mockRemoveNode = vi.fn()
    mockRemoveNodes = vi.fn()
    mockAddEdge = vi.fn()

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
          domainAddNode: mockAddNode as any,
          domainRemoveNode: mockRemoveNode as any,
          domainRemoveNodes: mockRemoveNodes as any,
          domainAddEdge: mockAddEdge as any,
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
          domainAddNode: mockAddNode as any,
          domainRemoveNode: mockRemoveNode as any,
          domainRemoveNodes: mockRemoveNodes as any,
          domainAddEdge: mockAddEdge as any,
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
      { id: '1', selected: true, position: { x: 0, y: 0 }, data: {} },
      { id: '2', selected: false, position: { x: 0, y: 0 }, data: {} },
      { id: '3', selected: true, position: { x: 0, y: 0 }, data: {} },
    ] as any

    const { result } = renderHook(
      () =>
        useNodeHandlers({
          doc: mockDoc as GraphDocument,
          domainAddNode: mockAddNode as any,
          domainRemoveNode: mockRemoveNode as any,
          domainRemoveNodes: mockRemoveNodes as any,
          domainAddEdge: mockAddEdge as any,
          rfNodes,
        }),
      { wrapper: ReactFlowProvider }
    )

    expect(result.current.selectionCount).toBe(2)
  })
})
