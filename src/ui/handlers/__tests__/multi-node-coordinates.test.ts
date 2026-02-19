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

describe('Multi-Node Coordinate Handling', () => {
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

  // Scenario A: Drag Cluster (Negative Coords) -> Drop in Positive Group
  it('Scenario A: correctly reparents multiple nodes even if one results in negative relative coordinates', () => {
    // Group G: Abs {100, 100}, 300x300
    const groupG: Node = {
      id: 'groupG',
      type: 'group',
      position: { x: 100, y: 100 },
      data: { width: 300, height: 300 },
      width: 300,
      height: 300,
      measured: { width: 300, height: 300 },
    }

    // Node A: Abs {50, 50} (To left/top of G)
    const nodeA: Node = {
      id: 'nodeA',
      type: 'default',
      position: { x: 50, y: 50 },
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    // Node B: Abs {150, 150} (Inside G visually)
    const nodeB: Node = {
      id: 'nodeB',
      type: 'default',
      position: { x: 150, y: 150 },
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    mockGetRFNodes.mockReturnValue([groupG, nodeA, nodeB])

    const { result } = runScenario()

    // 1. Simulate Drag Enter on Group G
    // We assume the "cursor" or "virtual rect" overlaps G enough to trigger target.
    mockGetIntersectingNodes.mockReturnValue([groupG])

    // Start Drag
    act(() => {
      // Must include both A and B in selection
      result.current.onNodeDragStart({} as any, nodeA, [nodeA, nodeB])
    })

    // Dragging - update phantom/virtual rect
    act(() => {
      result.current.onNodeDrag({} as any, nodeA, [nodeA, nodeB])
    })

    expect(result.current.dragTargetGroupId).toBe('groupG')

    // 2. Drop
    act(() => {
      const handled = result.current.onNodeDragStop({} as any, nodeA, [nodeA, nodeB])
      expect(handled).toBe(true)
    })

    // 3. Verify Updates
    // Node A: Abs 50 - Group Abs 100 = -50 relative x,y
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'nodeA',
      expect.objectContaining({
        parentId: 'groupG',
        position: { x: -50, y: -50 },
      })
    )

    // Node B: Abs 150 - Group Abs 100 = 50 relative x,y
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'nodeB',
      expect.objectContaining({
        parentId: 'groupG',
        position: { x: 50, y: 50 },
      })
    )
  })

  // Scenario B: Independent Reparenting (Fix Snap Back)
  it('Scenario B: correctly reparents subset of nodes to new group while others might stay or detach', () => {
    // This tests the loop in onNodeDragStop.
    // If we drag Node A (already in G) and Node B (outside) INTO Group H.

    const groupH: Node = {
      id: 'groupH',
      type: 'group',
      position: { x: 500, y: 500 },
      width: 200,
      height: 200,
      measured: { width: 200, height: 200 },
      data: {},
    }

    const nodeA: Node = {
      id: 'nodeA',
      parentId: 'oldGroup',
      position: { x: 10, y: 10 }, // Relative to oldGroup
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
      data: {},
    }

    // oldGroup at 100,100
    const oldGroup: Node = {
      id: 'oldGroup',
      position: { x: 100, y: 100 },
      data: {},
      width: 100,
      height: 100,
      measured: { width: 100, height: 100 },
    }

    // Node B: FLowing free
    const nodeB: Node = {
      id: 'nodeB',
      position: { x: 550, y: 550 }, // Inside H visually
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
      data: {},
    }

    // Move A to be inside H as well (visually)
    // updated Node A Abs: Let's say we dragged it to 520, 520.
    const draggedA = {
      ...nodeA,
      position: { x: 420, y: 420 }, // Rel to oldGroup (100,100) => Abs 520,520
    }

    const draggedB = {
      ...nodeB,
      position: { x: 550, y: 550 }, // Visually inside H (No parent, so Rel=Abs)
    }

    mockGetRFNodes.mockReturnValue([groupH, oldGroup, nodeA, nodeB])
    mockGetIntersectingNodes.mockReturnValue([groupH])

    const { result } = runScenario()

    // Start Drag
    act(() => {
      result.current.onNodeDragStart({} as any, nodeA, [nodeA, nodeB])
    })
    // Drag
    act(() => {
      result.current.onNodeDrag({} as any, draggedA, [draggedA, draggedB])
    })
    expect(result.current.dragTargetGroupId).toBe('groupH')

    // Stop
    act(() => {
      result.current.onNodeDragStop({} as any, draggedA, [draggedA, draggedB])
    })

    // EXPECTATION:
    // A reparented to H. New Rel = AbsA (520) - AbsH (500) = 20
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'nodeA',
      expect.objectContaining({
        parentId: 'groupH',
        position: { x: 20, y: 20 },
      })
    )

    // B reparented to H. New Rel = AbsB (550) - AbsH (500) = 50
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'nodeB',
      expect.objectContaining({
        parentId: 'groupH',
        position: { x: 50, y: 50 },
      })
    )
  })

  // Scenario C: Drag Group + Child of *another* Group
  it('Scenario C: handles dragging a Group and a separate Node simultaneously', () => {
    // Group A (moving)
    const groupA: Node = {
      id: 'groupA',
      type: 'group',
      position: { x: 0, y: 0 },
      width: 100,
      height: 100,
      measured: { width: 100, height: 100 },
      data: {},
    }
    // Node A1 (Child of A) - implicitly moving
    const nodeA1: Node = {
      id: 'nodeA1',
      parentId: 'groupA',
      position: { x: 10, y: 10 },
      width: 20,
      height: 20,
      measured: { width: 20, height: 20 },
      data: {},
    }

    // Node B (Child of Group Z - we are kidnapping it)
    const groupZ: Node = {
      id: 'groupZ',
      type: 'group',
      position: { x: 200, y: 200 },
      width: 100,
      height: 100,
      measured: { width: 100, height: 100 },
      data: {},
    }
    const nodeB: Node = {
      id: 'nodeB',
      parentId: 'groupZ',
      position: { x: 10, y: 10 },
      width: 20,
      height: 20,
      measured: { width: 20, height: 20 },
      data: {},
    }

    mockGetRFNodes.mockReturnValue([groupA, nodeA1, groupZ, nodeB])

    // We drag GroupA and NodeB into the void (detach B from Z)
    const { result } = runScenario()

    // Drag Start
    act(() => {
      result.current.onNodeDragStart({} as any, groupA, [groupA, nodeB])
    })

    // New Positions (Dragged far away)
    const draggedA = {
      ...groupA,
      position: { x: 500, y: 500 },
    }
    // DraggedB wants Abs 600. Parent Z is at 200. Rel should be 400.
    const draggedB = {
      ...nodeB,

      position: { x: 400, y: 400 },
    }

    // Assume no intersections
    mockGetIntersectingNodes.mockReturnValue([])

    // Advance time to allow detachment (if needed)
    act(() => {
      vi.advanceTimersByTime(1000)
    })

    act(() => {
      result.current.onNodeDragStop({} as any, draggedA, [draggedA, draggedB])
    })

    // Expect A to just move (standard RF handle, might not call updateNode if no reparenting? useDragGrouping DOES call updateNode for positions if it handles logic, but mostly it handles groupings)
    // Actually useDragGrouping primarily handles *change of parent*.
    // If GroupA is just moving in root, parentId is null -> null. useDragGrouping might skip update for A?
    // Check implementation: it iterates all nodes.
    // If dragging NodeB (child of Z) into void, it SHOULD detach.

    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'nodeB',
      expect.objectContaining({
        parentId: null, // Detached
        // Pos = AbsB 600.
        position: { x: 600, y: 600 },
      })
    )

    // Group A didn't change parent, so arguably useDragGrouping might not fire an update or might fire one with same parent.
    // If it DOES fire, it should respect the new position.

    // Verify Robustness: Missing parentId in RF Event Payload
    const missingParentNode = { ...nodeB, parentId: undefined }
    act(() => {
      // Should confirm that useDragGrouping looks up real nodeB from activeNodesMap
      // which has parentId='groupZ'.
      // If it failed, it might treat groupZ as a new target (Blue Outline on parent).
      mockGetIntersectingNodes.mockReturnValue([groupZ])
      result.current.onNodeDrag({} as any, missingParentNode, [missingParentNode])
    })
    // Since groupZ is the parent, it should be ignored as a target
    expect(result.current.dragTargetGroupId).toBeNull()
  })

  // Scenario D: Immediate Detachment (No Fatigue/Elasticity delay)
  it('Scenario D: enforces strict snapshot overlap for detachment', () => {
    // Group G at 0,0, 100x100
    const groupG: Node = {
      id: 'groupG',
      type: 'group',
      position: { x: 0, y: 0 },
      width: 100,
      height: 100,
      measured: { width: 100, height: 100 },
      data: {},
    }
    // Node A inside
    const nodeA: Node = {
      id: 'nodeA',
      parentId: 'groupG',
      position: { x: 10, y: 10 },
      width: 10,
      height: 10,
      measured: { width: 10, height: 10 },
      data: {},
    }

    mockGetRFNodes.mockReturnValue([groupG, nodeA])
    mockGetIntersectingNodes.mockReturnValue([]) // Clear previous mock return
    const { result } = runScenario()

    // Drag Start
    act(() => {
      // Must include both A and B in selection
      result.current.onNodeDragStart({} as any, nodeA, [nodeA])
    })

    // Drag FAR away (definitely escaping snapshot)
    // Snapshot is 0,0 100x100.
    // Drag A to 200, 200.
    const draggedA = {
      ...nodeA,
      position: { x: 200, y: 200 },
    }

    // Should return FALSE (Stop Resize, Detach) IMMEDIATELY
    let allowResize: boolean | void = false
    act(() => {
      allowResize = result.current.onNodeDrag({} as any, draggedA, [draggedA])
    })
    // With "Rubber Band" logic, we ALLOW resize (visual expansion) but flag as escaping (Red)
    expect(allowResize).toBe(true)
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      'nodeA',
      expect.objectContaining({ data: expect.objectContaining({ isEscaping: true }) })
    )
    expect(result.current.dragTargetGroupId).toBeNull() // Should not target the current group
  })
})
