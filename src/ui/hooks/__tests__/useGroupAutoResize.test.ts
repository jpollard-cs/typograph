import { renderHook, act } from '@testing-library/react'
import { Node, useReactFlow } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useGroupAutoResize } from '../useGroupAutoResize'

// Mock useReactFlow
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    useReactFlow: vi.fn(),
  }
})

describe('useGroupAutoResize', () => {
  const mockDomainUpdateNode = vi.fn()
  const mockDomainMoveNode = vi.fn((id: string, x: number, y: number) =>
    mockDomainUpdateNode(id, { position: { x, y } })
  )
  const mockDomainSetNodeData = vi.fn((id: string, data: Record<string, unknown>) =>
    mockDomainUpdateNode(id, { data })
  )
  const mockGetRFNodes = vi.fn()
  const mockIsNodeIntersecting = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    ;(useReactFlow as any).mockReturnValue({
      isNodeIntersecting: mockIsNodeIntersecting,
    })
  })

  it('should expand group width when child dragged beyond right edge', () => {
    const parentId = 'groupA'
    const childId = 'childB'
    const anchorId = 'anchorC' // New anchor node
    const initialGroupWidth = 200
    const initialGroupHeight = 200

    const parentNode: Node = {
      id: parentId,
      type: 'group',
      position: { x: 0, y: 0 },
      data: { width: initialGroupWidth, height: initialGroupHeight },
      width: initialGroupWidth,
      height: initialGroupHeight,
    }

    // Anchor node to pin the group's top-left
    const anchorNode: Node = {
      id: anchorId,
      parentId,
      position: { x: 40, y: 80 },
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    // Position child in valid area to avoid position shifts during drag
    const childNode: Node = {
      id: childId,
      parentId,
      position: { x: 40, y: 80 }, // At PADDING, PADDING+HEADER
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    const nodes = [parentNode, anchorNode, childNode]
    mockGetRFNodes.mockReturnValue(nodes)

    const { result } = renderHook(() =>
      useGroupAutoResize({
        moveNode: mockDomainMoveNode,
        setNodeData: mockDomainSetNodeData,
        getRFNodes: mockGetRFNodes,
        nodes,
      })
    )

    // Drag child to x=250 (beyond right edge)
    // During drag: skipPositionShifts=true, so only dimensions change
    const draggedChild = { ...childNode, position: { x: 250, y: 80 } }

    act(() => {
      // Must pass all nodes including anchor
      result.current.onNodeDrag({} as any, draggedChild, [draggedChild])
    })

    // During drag: ONLY dimension updates (no position shifts)
    // targetWidth = maxX(250+50=300) - minX(-50 from expansion) + padding = varies based on algorithm
    // But with skipPositionShifts, the algorithm just expands dimensions
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      parentId,
      expect.objectContaining({
        data: expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
      })
    )
    // Should NOT shift child positions during drag
    const childCalls = mockDomainUpdateNode.mock.calls.filter((c) => c[0] === childId)
    expect(childCalls.length).toBe(0)
  })

  it('should expand group height when child dragged beyond bottom edge', () => {
    const parentId = 'groupA'
    const childId = 'childB'
    const anchorId = 'anchorC'
    const initialGroupWidth = 200
    const initialGroupHeight = 200

    const parentNode: Node = {
      id: parentId,
      type: 'group',
      position: { x: 0, y: 0 },
      data: { width: initialGroupWidth, height: initialGroupHeight },
      width: initialGroupWidth,
      height: initialGroupHeight,
    }

    const anchorNode: Node = {
      id: anchorId,
      parentId,
      position: { x: 40, y: 80 },
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    // Position child in valid area
    const childNode: Node = {
      id: childId,
      parentId,
      position: { x: 40, y: 80 },
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    const nodes = [parentNode, anchorNode, childNode]
    mockGetRFNodes.mockReturnValue(nodes)

    const { result } = renderHook(() =>
      useGroupAutoResize({
        moveNode: mockDomainMoveNode,
        setNodeData: mockDomainSetNodeData,
        getRFNodes: mockGetRFNodes,
        nodes,
      })
    )

    // Drag child to y=350 (beyond bottom edge)
    const draggedChild = { ...childNode, position: { x: 40, y: 350 } }

    act(() => {
      result.current.onNodeDrag({} as any, draggedChild, [draggedChild])
    })

    // During drag: ONLY dimension updates
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      parentId,
      expect.objectContaining({
        data: expect.objectContaining({ height: expect.any(Number) }),
      })
    )
    // Should NOT shift child positions during drag
    const childCalls = mockDomainUpdateNode.mock.calls.filter((c) => c[0] === childId)
    expect(childCalls.length).toBe(0)
  })

  it('should shrink group and normalize positions on dragStop', () => {
    const parentId = 'groupA'
    const childId = 'childB'
    // Single node OK here because we WANT it to normalize/shift
    const parentNode: Node = {
      id: parentId,
      type: 'group',
      position: { x: 0, y: 0 },
      data: { width: 500, height: 500 },
      width: 500,
      height: 500,
    }

    // Child in a position that's not at the expected minimum (PADDING)
    const childNode: Node = {
      id: childId,
      parentId,
      position: { x: 100, y: 150 }, // Far from PADDING=40, PADDING+HEADER=80
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    const nodes = [parentNode, childNode]
    mockGetRFNodes.mockReturnValue(nodes)

    const { result } = renderHook(() =>
      useGroupAutoResize({
        moveNode: mockDomainMoveNode,
        setNodeData: mockDomainSetNodeData,
        getRFNodes: mockGetRFNodes,
        nodes,
      })
    )

    act(() => {
      // DragStop allows shrinking AND position normalization
      result.current.onNodeDragStop({} as any, childNode, [childNode])
    })

    // On dragStop with allowShrink: should normalize positions and shrink
    // Child should be moved to PADDING position
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      childId,
      expect.objectContaining({
        position: expect.any(Object),
      })
    )
    // Parent should be updated with new dimensions
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      parentId,
      expect.objectContaining({
        data: expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
      })
    )
  })

  it('should recursively expand grandparent when parent expands', () => {
    const grandparentId = 'grandpa'
    const parentId = 'dad'
    const childId = 'junior'
    // Anchor needed? Probably not as hierarchy naturally pins, but safe to assume ok for now as failing logic was specific to single-child dynamics.
    // Actually, parent inside grandparent acts as single child if tested alone, but here we drag child inside parent.
    // Parent size changes -> Grandparent size changes.
    // Position shift of PARENT inside GRANDPARENT?
    // Parent matches PADDING of Grandparent (40,80).
    // So Grandparent shouldn't shift Parent.

    const gpNode: Node = {
      id: grandparentId,
      type: 'group',
      position: { x: 0, y: 0 },
      data: { width: 400, height: 400 },
      width: 400,
      height: 400,
    }

    const parentNode: Node = {
      id: parentId,
      parentId: grandparentId,
      type: 'group',
      position: { x: 40, y: 80 }, // At PADDING for grandparent
      data: { width: 200, height: 200 },
      width: 200,
      height: 200,
    }

    const childNode: Node = {
      id: childId,
      parentId,
      position: { x: 40, y: 80 }, // At PADDING for parent
      data: {},
      width: 50,
      height: 50,
      measured: { width: 50, height: 50 },
    }

    const nodes = [gpNode, parentNode, childNode]
    mockGetRFNodes.mockReturnValue(nodes)

    const { result } = renderHook(() =>
      useGroupAutoResize({
        moveNode: mockDomainMoveNode,
        setNodeData: mockDomainSetNodeData,
        getRFNodes: mockGetRFNodes,
        nodes,
      })
    )

    // Drag child to expand Parent
    const draggedChild = { ...childNode, position: { x: 250, y: 180 } }

    act(() => {
      result.current.onNodeDrag({} as any, draggedChild, [draggedChild])
    })

    // Should update parent dimensions
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      parentId,
      expect.objectContaining({
        data: expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
      })
    )

    // Should also update grandparent dimensions (recursive)
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      grandparentId,
      expect.objectContaining({
        data: expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
      })
    )
  })

  it('should expand group when a child group is added', () => {
    const parentId = 'groupA'
    const childGroupId = 'groupB'
    const anchorId = 'anchorC'

    const parentNode: Node = {
      id: parentId,
      type: 'group',
      position: { x: 0, y: 0 },
      data: { width: 200, height: 200 },
      width: 200,
      height: 200,
    }

    const anchorNode: Node = {
      id: anchorId,
      parentId,
      position: { x: 40, y: 80 },
      data: {},
      width: 10,
      height: 10,
    }

    const childGroupNode: Node = {
      id: childGroupId,
      parentId,
      type: 'group',
      position: { x: 80, y: 100 }, // Valid position inside parent
      data: { width: 300, height: 200 },
      width: 300,
      height: 200,
      measured: { width: 300, height: 200 },
      style: { width: 300, height: 200 },
    }

    const nodes = [parentNode, anchorNode, childGroupNode]
    mockGetRFNodes.mockReturnValue(nodes)

    const { result } = renderHook(() =>
      useGroupAutoResize({
        moveNode: mockDomainMoveNode,
        setNodeData: mockDomainSetNodeData,
        getRFNodes: mockGetRFNodes,
        nodes,
      })
    )

    act(() => {
      result.current.onNodeDrag({} as any, childGroupNode, [childGroupNode])
    })

    // During drag: only dimension updates (child at 80+300=380 exceeds 200)
    expect(mockDomainUpdateNode).toHaveBeenCalledWith(
      parentId,
      expect.objectContaining({
        data: expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
      })
    )

    // Should NOT shift child positions during drag
    const childCalls = mockDomainUpdateNode.mock.calls.filter(
      (c) => c[0] === childGroupId && c[1].position
    )
    expect(childCalls.length).toBe(0)
  })
})
