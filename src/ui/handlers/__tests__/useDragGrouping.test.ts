import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

import { useDragGrouping } from '../useDragGrouping'

// Mock useReactFlow
const mockGetIntersectingNodes = vi.fn()
const mockIsNodeIntersecting = vi.fn()

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({
    getIntersectingNodes: mockGetIntersectingNodes,
    isNodeIntersecting: mockIsNodeIntersecting,
  }),
}))

describe('useDragGrouping', () => {
  let mockMoveNode: Mock
  let mockReparentNode: Mock
  let mockSetNodeData: Mock
  let mockGetRFNodes: Mock

  beforeEach(() => {
    mockMoveNode = vi.fn()
    mockReparentNode = vi.fn()
    mockSetNodeData = vi.fn()
    mockGetRFNodes = vi.fn()
    mockGetIntersectingNodes.mockReset()
    mockIsNodeIntersecting.mockReset()
  })

  it('should initialize with no drag target', () => {
    const { result } = renderHook(() =>
      useDragGrouping({
        moveNode: mockMoveNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    expect(result.current.dragTargetGroupId).toBeNull()
    expect(result.current.dragLeavingGroupId).toBeNull()
  })

  it('should detect reparenting target using getIntersectingNodes', () => {
    const { result } = renderHook(() =>
      useDragGrouping({
        moveNode: mockMoveNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    const draggedNode = {
      id: 'node1',
      type: 'box',
      position: { x: 100, y: 100 },
      data: {},
      measured: { width: 200, height: 150 }, // Required for hook to process drag
    }
    const groupNode = {
      id: 'group1',
      type: 'group',
      position: { x: 50, y: 50 },
      data: { width: 300, height: 200 },
      measured: { width: 300, height: 200 },
    }

    mockGetRFNodes.mockReturnValue([draggedNode, groupNode])

    // Mock intersection detection
    mockGetIntersectingNodes.mockReturnValue([groupNode])

    // Start drag
    act(() => {
      result.current.onNodeDragStart({} as any, draggedNode as any, [draggedNode as any])
    })

    // Drag
    act(() => {
      result.current.onNodeDrag({} as any, draggedNode as any, [draggedNode as any])
    })

    // We now pass an absolute RECT, not the node object
    // { x: 100, y: 100, width: 200, height: 150 } (using defaults/fallbacks in code)
    expect(mockGetIntersectingNodes).toHaveBeenCalledWith(
      expect.objectContaining({
        x: 100,
        y: 100,
        width: 200,
        height: 150,
      }),
      true
    )
    expect(result.current.dragTargetGroupId).toBe('group1')
  })

  // REMOVED: 'should prevent detachment when pendingReparentOperations is active'
  // Reasoning: We removed the module-level pendingReparentOperations map in favor of
  // robust state consistency checks (isParentInSync) and direct API usage.
  // The logic tested here is no longer relevant in this form.
})
