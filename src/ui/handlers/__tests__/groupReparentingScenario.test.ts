import { renderHook, act } from '@testing-library/react'
import { Node } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { useDragGrouping } from '../useDragGrouping'

// Mock useReactFlow
const mockGetIntersectingNodes = vi.fn()
const mockIsNodeIntersecting = vi.fn()
const mockScreenToFlowPosition = vi.fn().mockReturnValue({ x: 0, y: 0 })
const mockGetRFNodes = vi.fn()
const mockDomainUpdateNode = vi.fn()
const mockDomainMoveNode = vi.fn((id: string, x: number, y: number) =>
  mockDomainUpdateNode(id, { position: { x, y } })
)
const mockDomainReparentNode = vi.fn(
  (id: string, parentId: string | null, position: { x: number; y: number }) =>
    mockDomainUpdateNode(id, { parentId, position })
)
const mockDomainSetNodeData = vi.fn((id: string, data: Record<string, unknown>) =>
  mockDomainUpdateNode(id, { data })
)

vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    useReactFlow: () => ({
      getIntersectingNodes: mockGetIntersectingNodes,
      isNodeIntersecting: mockIsNodeIntersecting,
      screenToFlowPosition: mockScreenToFlowPosition,
    }),
  }
})

describe('Group Reparenting Scenario (A -> B -> A)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const runScenario = () => {
    return renderHook(() =>
      useDragGrouping({
        moveNode: mockDomainMoveNode,
        reparentNode: mockDomainReparentNode,
        setNodeData: mockDomainSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )
  }

  it('should correctly handle coordinates when nesting and un-nesting Group B into Group A', () => {
    // --- SETUP ---
    // Group A: Absolute { x: 100, y: 100 }, Dimensions 300x300
    const groupA: Node = {
      id: 'groupA',
      type: 'group',
      position: { x: 100, y: 100 },
      data: { width: 300, height: 300 },
      width: 300,
      height: 300,
      measured: { width: 300, height: 300 },
    }

    // Group B: Absolute { x: 250, y: 250 }, Dimensions 100x100
    // Initial State (Before Drag 1)
    let groupB: Node = {
      id: 'groupB',
      type: 'group',
      position: { x: 250, y: 250 },
      data: { width: 100, height: 100 },
      width: 100,
      height: 100,
      measured: { width: 100, height: 100 },
    }

    mockGetRFNodes.mockReturnValue([groupA, groupB])

    const { result } = runScenario()

    // --- STEP 1: Drag B into A ---
    // User drags B.
    // Mock intersection: B intersects A
    mockGetIntersectingNodes.mockReturnValue([groupA])
    mockIsNodeIntersecting.mockReturnValue(false) // Not parent yet

    // 1.1 Start Drag
    act(() => {
      result.current.onNodeDragStart({} as any, groupB, [groupB])
    })

    // 1.2 Dragging
    act(() => {
      result.current.onNodeDrag({} as any, groupB, [groupB])
    })

    expect(result.current.dragTargetGroupId).toBe('groupA')

    // 1.3 Drop B into A
    act(() => {
      const handled = result.current.onNodeDragStop({} as any, groupB, [groupB])
      expect(handled).toBe(true)
    })

    // CHECK 1: Expected Relative Position
    // Rel = AbsB - AbsA = 250 - 100 = 150
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'groupB',
      expect.objectContaining({
        parentId: 'groupA',
        position: { x: 150, y: 150 },
      })
    )

    // --- UPDATE STATE simulate Apply ---
    // B is now child of A.
    groupB = {
      ...groupB,
      parentId: 'groupA',
      position: { x: 150, y: 150 }, // Relative position
      height: 100,
    }
    mockGetRFNodes.mockReturnValue([groupA, groupB])

    // --- STEP 2: Drag B OUT of A ---
    // User moves selection.
    // Target Visual Position: Absolute { 500, 500 }
    // Parent A is at { 100, 100 }
    // So User drags B to Relative Position { 400, 400 } (500 - 100)

    const draggedB_Out = {
      ...groupB,
      position: { x: 400, y: 400 }, // NEW relative position from drag event
      // Note: We intentionally simulate stale/irrelevant computed values here
      // to ensure useDragGrouping ignores them for the dragged node.
    }

    // B is no longer intersecting A (visually)
    mockGetIntersectingNodes.mockReturnValue([])
    mockIsNodeIntersecting.mockReturnValue(false)

    // Need to start a new drag to capture parent snapshot for detachment detection
    act(() => {
      result.current.onNodeDragStart({} as any, groupB, [groupB])
    })

    // First drag event - starts the fatigue timer (because we are "escaping" to 400,400)
    act(() => {
      result.current.onNodeDrag({ clientX: 0, clientY: 0 } as any, draggedB_Out, [draggedB_Out])
    })

    // Advance time beyond 800ms fatigue threshold
    act(() => {
      vi.advanceTimersByTime(850)
    })

    // Second drag event - triggers detachment now that timer expired
    act(() => {
      result.current.onNodeDrag({ clientX: 0, clientY: 0 } as any, draggedB_Out, [draggedB_Out])
    })

    expect(result.current.dragLeavingGroupId).toBe('groupA')
    expect(result.current.dragTargetGroupId).toBe(null)

    // 2.2 Drop (Detach)
    act(() => {
      const handled = result.current.onNodeDragStop({} as any, draggedB_Out, [draggedB_Out])
      expect(handled).toBe(true)
    })

    // CHECK 2: Expected Absolute Position (500, 500)
    // Logic: draggedB_Out.position (400) + parentA.computed.positionAbsolute (100) = 500
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'groupB',
      expect.objectContaining({
        parentId: null,
        position: { x: 500, y: 500 },
      })
    )

    // --- UPDATE STATE simulate Apply ---
    groupB = {
      ...groupB,
      parentId: undefined,
      position: { x: 500, y: 500 },
      height: 100,
    }
    mockGetRFNodes.mockReturnValue([groupA, groupB])

    // --- STEP 3: Add B to A AGAIN ---
    // Move B back to overlap A. Abs { 150, 150 }
    const draggedB_InAgain = {
      ...groupB,
      position: { x: 150, y: 150 },
    }

    mockGetIntersectingNodes.mockReturnValue([groupA])
    mockIsNodeIntersecting.mockReturnValue(false)

    act(() => {
      // Must start a NEW drag operation to reset dragStartParentBounds
      // otherwise it remembers 'groupA' from the previous drag-out.
      result.current.onNodeDragStart({} as any, draggedB_InAgain, [draggedB_InAgain])
    })

    act(() => {
      result.current.onNodeDrag({} as any, draggedB_InAgain, [draggedB_InAgain])
    })
    expect(result.current.dragTargetGroupId).toBe('groupA')

    // 3.1 Drop
    act(() => {
      const handled = result.current.onNodeDragStop({} as any, draggedB_InAgain, [draggedB_InAgain])
      expect(handled).toBe(true)
    })

    // CHECK 3: Relative calc
    // Rel = AbsB - AbsA = 150 - 100 = 50.
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'groupB',
      expect.objectContaining({
        parentId: 'groupA',
        position: { x: 50, y: 50 },
      })
    )
  })
})
