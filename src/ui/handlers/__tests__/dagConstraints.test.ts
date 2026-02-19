import { renderHook, act } from '@testing-library/react'
import { Node } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useDragGrouping } from '../useDragGrouping'

// Mock useReactFlow
const mockGetIntersectingNodes = vi.fn()
const mockIsNodeIntersecting = vi.fn()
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
    }),
  }
})

describe('DAG Constraints Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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

  it('should prevent nesting Group A into Group B if Group B is arguably a descendant of A', () => {
    // SCENARIO: A -> B. User tries to drag A into B.
    // This is the classic "Ouroboros" cycle.

    // Group A (Root)
    const groupA: Node = {
      id: 'groupA',
      type: 'group',
      position: { x: 0, y: 0 },
      data: { width: 400, height: 400 },
      width: 400,
      height: 400,
      measured: { width: 400, height: 400 },
    }

    // Group B (Child of A)
    const groupB: Node = {
      id: 'groupB',
      type: 'group',
      parentId: 'groupA', // B is inside A
      position: { x: 50, y: 50 },
      data: { width: 200, height: 200 },
      width: 200,
      height: 200,
      measured: { width: 200, height: 200 },
    }

    // Setup State
    mockGetRFNodes.mockReturnValue([groupA, groupB])

    const { result } = runScenario()

    // --- ATTEMPT: Drag A into B ---
    // User drags Group A.
    // It visually intersects Group B.

    mockGetIntersectingNodes.mockReturnValue([groupB])

    act(() => {
      // Drag Start
      result.current.onNodeDragStart({} as any, groupA, [groupA])
    })

    // Drag Update
    act(() => {
      result.current.onNodeDrag({} as any, groupA, [groupA])
    })

    // Expectation:
    // Logic should detect that B is a child of A.
    // Therefore dragging A into B is invalid.
    // dragTargetGroupId should be null (or at least NOT 'groupB')

    // Note: The `intersections` filter in `onNodeDrag` uses `isDescendant`.
    // If B is descendant of A, it should filter B out from candidates.
    expect(result.current.dragTargetGroupId).not.toBe('groupB')
    expect(result.current.dragTargetGroupId).toBeNull()
  })

  it('should allow valid nesting (C -> B where B is in A)', () => {
    // SCENARIO: A -> B. User drags C into B. Valid.

    const groupA: Node = {
      id: 'groupA',
      type: 'group',
      position: { x: 0, y: 0 },
      width: 400,
      height: 400,
      measured: { width: 400, height: 400 },
      data: { width: 400, height: 400 },
    }

    const groupB: Node = {
      id: 'groupB',
      type: 'group',
      parentId: 'groupA',
      position: { x: 50, y: 50 },
      width: 200,
      height: 200,
      measured: { width: 200, height: 200 },
      data: { width: 200, height: 200 },
    }

    const groupC: Node = {
      id: 'groupC',
      type: 'group',
      position: { x: 300, y: 300 },
      width: 100,
      height: 100,
      measured: { width: 100, height: 100 },
      data: { width: 100, height: 100 },
    }

    mockGetRFNodes.mockReturnValue([groupA, groupB, groupC])

    const { result } = runScenario()

    // Drag C into B
    mockGetIntersectingNodes.mockReturnValue([groupB]) // Intersects B (and maybe A, but B is smaller)

    act(() => {
      result.current.onNodeDrag({} as any, groupC, [groupC])
    })

    // Should target groupB
    expect(result.current.dragTargetGroupId).toBe('groupB')
  })
})
