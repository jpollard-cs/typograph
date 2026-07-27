import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

import { useGroupModeHandlers } from '../useGroupModeHandlers'

describe('useGroupModeHandlers', () => {
  let mockAddNode: Mock
  let mockUpdateNode: Mock
  let mockReparentNode: Mock
  let mockSetNodeData: Mock
  let mockGetRFNodes: Mock

  beforeEach(() => {
    mockAddNode = vi.fn()
    mockUpdateNode = vi.fn()
    mockReparentNode = vi.fn(
      (id: string, parentId: string | null, position: { x: number; y: number }) =>
        mockUpdateNode(id, { parentId, position })
    )
    mockSetNodeData = vi.fn((id: string, data: Record<string, unknown>) =>
      mockUpdateNode(id, { data })
    )
    mockGetRFNodes = vi.fn()
  })

  it('should initialize with group mode off', () => {
    mockGetRFNodes.mockReturnValue([])

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    expect(result.current.groupMode).toBe(false)
    expect(result.current.groupModeNodes.size).toBe(0)
  })

  it('should toggle group mode on and off', () => {
    mockGetRFNodes.mockReturnValue([])

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    act(() => {
      result.current.handleToggleGroupMode()
    })

    expect(result.current.groupMode).toBe(true)

    act(() => {
      result.current.handleToggleGroupMode()
    })

    expect(result.current.groupMode).toBe(false)
    expect(result.current.groupModeNodes.size).toBe(0)
  })

  it('should add and remove nodes from selection when tapped', () => {
    mockGetRFNodes.mockReturnValue([])

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    // Enable group mode
    act(() => {
      result.current.handleToggleGroupMode()
    })

    // Select first node
    act(() => {
      result.current.handleGroupModeTap('node1')
    })

    expect(result.current.groupModeNodes.has('node1')).toBe(true)
    expect(result.current.groupModeNodes.size).toBe(1)

    // Select second node
    act(() => {
      result.current.handleGroupModeTap('node2')
    })

    expect(result.current.groupModeNodes.size).toBe(2)

    // Deselect first node
    act(() => {
      result.current.handleGroupModeTap('node1')
    })

    expect(result.current.groupModeNodes.has('node1')).toBe(false)
    expect(result.current.groupModeNodes.size).toBe(1)
  })

  it('preserves immediate selections made after entering group mode', () => {
    mockGetRFNodes.mockReturnValue([
      { id: 'node1', selected: true },
      { id: 'node2', selected: false },
    ])

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    act(() => {
      result.current.handleToggleGroupMode()
    })

    expect([...result.current.groupModeNodes]).toEqual(['node1'])

    act(() => {
      result.current.handleGroupModeTap('node2')
    })

    expect([...result.current.groupModeNodes]).toEqual(['node1', 'node2'])
  })

  it('should not select nodes when group mode is off', () => {
    mockGetRFNodes.mockReturnValue([])

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    act(() => {
      result.current.handleGroupModeTap('node1')
    })

    expect(result.current.groupModeNodes.size).toBe(0)
  })

  it('should not create group with fewer than 2 nodes selected', () => {
    mockGetRFNodes.mockReturnValue([
      { id: 'node1', type: 'box', position: { x: 0, y: 0 }, width: 200, height: 100 },
    ])

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    // Enable group mode and select one node
    act(() => {
      result.current.handleToggleGroupMode()
    })

    act(() => {
      result.current.handleGroupModeTap('node1')
    })

    act(() => {
      result.current.handleConfirmGroup()
    })

    expect(mockAddNode).not.toHaveBeenCalled()
  })

  describe('group sizing', () => {
    it('should calculate group size to contain all selected nodes', () => {
      const testNodes = [
        { id: 'node1', type: 'box', position: { x: 100, y: 100 }, width: 200, height: 100 },
        { id: 'node2', type: 'box', position: { x: 400, y: 200 }, width: 200, height: 100 },
      ]
      mockGetRFNodes.mockReturnValue(testNodes)

      const { result } = renderHook(() =>
        useGroupModeHandlers({
          addNode: mockAddNode,
          reparentNode: mockReparentNode,
          setNodeData: mockSetNodeData,
          getRFNodes: mockGetRFNodes,
        })
      )

      // Enable group mode and select both nodes
      act(() => {
        result.current.handleToggleGroupMode()
      })

      act(() => {
        result.current.handleGroupModeTap('node1')
        result.current.handleGroupModeTap('node2')
      })

      act(() => {
        result.current.handleConfirmGroup()
      })

      // Check that addNode was called with proper dimensions
      expect(mockAddNode).toHaveBeenCalledTimes(1)
      const addedNode = mockAddNode.mock.calls[0][0]

      // minX = 100, maxX = 400 + 200 = 600
      // minY = 100, maxY = 200 + 100 = 300
      // PADDING = 40, HEADER_HEIGHT = 40
      // bounds.width = (600 - 100) + 2 * 40 = 580
      // bounds.height = (300 - 100) + 2 * 40 = 280
      // groupHeight = bounds.height + HEADER_HEIGHT = 280 + 40 = 320
      expect(addedNode.data.width).toBe(580)
      expect(addedNode.data.height).toBe(320)

      // Position should be at minX - PADDING, minY - PADDING - HEADER_HEIGHT
      // x = 100 - 40 = 60
      // y = 100 - 40 - 40 = 20
      expect(addedNode.position.x).toBe(60)
      expect(addedNode.position.y).toBe(20)
    })

    it('should handle nodes with measured dimensions', () => {
      const testNodes = [
        {
          id: 'node1',
          type: 'box',
          position: { x: 0, y: 0 },
          measured: { width: 150, height: 80 },
        },
        {
          id: 'node2',
          type: 'box',
          position: { x: 200, y: 100 },
          measured: { width: 180, height: 90 },
        },
      ]
      mockGetRFNodes.mockReturnValue(testNodes)

      const { result } = renderHook(() =>
        useGroupModeHandlers({
          addNode: mockAddNode,
          reparentNode: mockReparentNode,
          setNodeData: mockSetNodeData,
          getRFNodes: mockGetRFNodes,
        })
      )

      act(() => {
        result.current.handleToggleGroupMode()
      })

      act(() => {
        result.current.handleGroupModeTap('node1')
        result.current.handleGroupModeTap('node2')
      })

      act(() => {
        result.current.handleConfirmGroup()
      })

      const addedNode = mockAddNode.mock.calls[0][0]

      // minX = 0, maxX = 200 + 180 = 380
      // minY = 0, maxY = 100 + 90 = 190
      // PADDING = 40, HEADER_HEIGHT = 40
      // bounds.width = 380 - 0 + 2 * 40 = 460
      // bounds.height = 190 - 0 + 2 * 40 = 270
      // groupHeight = bounds.height + HEADER_HEIGHT = 270 + 40 = 310
      expect(addedNode.data.width).toBe(460)
      expect(addedNode.data.height).toBe(310)
    })

    it('should use default dimensions when node has no width/height', () => {
      const testNodes = [
        { id: 'node1', type: 'box', position: { x: 0, y: 0 } },
        { id: 'node2', type: 'box', position: { x: 300, y: 200 } },
      ]
      mockGetRFNodes.mockReturnValue(testNodes)

      const { result } = renderHook(() =>
        useGroupModeHandlers({
          addNode: mockAddNode,
          reparentNode: mockReparentNode,
          setNodeData: mockSetNodeData,
          getRFNodes: mockGetRFNodes,
        })
      )

      act(() => {
        result.current.handleToggleGroupMode()
      })

      act(() => {
        result.current.handleGroupModeTap('node1')
        result.current.handleGroupModeTap('node2')
      })

      act(() => {
        result.current.handleConfirmGroup()
      })

      const addedNode = mockAddNode.mock.calls[0][0]

      // Uses default width=100, height=60 from calculateGroupBounds
      // minX = 0, maxX = 300 + 100 = 400
      // minY = 0, maxY = 200 + 60 = 260
      // PADDING = 40, HEADER_HEIGHT = 40
      // bounds.width = 400 - 0 + 2 * 40 = 480
      // bounds.height = 260 - 0 + 2 * 40 = 340
      // groupHeight = bounds.height + HEADER_HEIGHT = 340 + 40 = 380
      expect(addedNode.data.width).toBe(480)
      expect(addedNode.data.height).toBe(380)
    })

    it('should update child node positions to be relative to group', async () => {
      const testNodes = [
        { id: 'node1', type: 'box', position: { x: 100, y: 100 }, width: 200, height: 100 },
        { id: 'node2', type: 'box', position: { x: 400, y: 200 }, width: 200, height: 100 },
      ]
      mockGetRFNodes.mockReturnValue(testNodes)

      const { result } = renderHook(() =>
        useGroupModeHandlers({
          addNode: mockAddNode,
          reparentNode: mockReparentNode,
          setNodeData: mockSetNodeData,
          getRFNodes: mockGetRFNodes,
        })
      )

      act(() => {
        result.current.handleToggleGroupMode()
      })

      act(() => {
        result.current.handleGroupModeTap('node1')
        result.current.handleGroupModeTap('node2')
      })

      act(() => {
        result.current.handleConfirmGroup()
      })

      // Child updates happen in a setTimeout, so we need to wait
      await new Promise((resolve) => setTimeout(resolve, 50))

      // updateNode should be called for each child (+ 1 for group dimensions)
      expect(mockUpdateNode).toHaveBeenCalled()

      // Group position: x=60 (100-40), y=20 (100-40-40)
      // PADDING = 40, HEADER_HEIGHT = 40
      // Node1 relative: x = 100 - 60 = 40, y = 100 - 20 = 80
      const node1Update = mockUpdateNode.mock.calls.find((call: unknown[]) => call[0] === 'node1')
      expect(node1Update?.[1].position.x).toBe(40)
      expect(node1Update?.[1].position.y).toBe(80)

      // Node2 relative: x = 400 - 60 = 340, y = 200 - 20 = 180
      const node2Update = mockUpdateNode.mock.calls.find((call: unknown[]) => call[0] === 'node2')
      expect(node2Update?.[1].position.x).toBe(340)
      expect(node2Update?.[1].position.y).toBe(180)
    })
  })

  it('should allow nesting of group nodes in new groups', async () => {
    const testNodes = [
      { id: 'node1', type: 'box', position: { x: 0, y: 0 }, width: 200, height: 100 },
      { id: 'node2', type: 'group', position: { x: 300, y: 0 }, width: 400, height: 300 },
      { id: 'node3', type: 'box', position: { x: 600, y: 0 }, width: 200, height: 100 },
    ]
    mockGetRFNodes.mockReturnValue(testNodes)

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    act(() => {
      result.current.handleToggleGroupMode()
    })

    act(() => {
      result.current.handleGroupModeTap('node1')
      result.current.handleGroupModeTap('node2') // This is a group - allowed to be nested
      result.current.handleGroupModeTap('node3')
    })

    act(() => {
      result.current.handleConfirmGroup()
    })

    // Child updates happen in a setTimeout, so we need to wait
    await new Promise((resolve) => setTimeout(resolve, 50))

    // All three nodes should be updated with parentId (groups can be nested)
    const node1Update = mockUpdateNode.mock.calls.find(
      (call: unknown[]) => call[0] === 'node1' && (call[1] as { parentId?: string }).parentId
    )
    const node2Update = mockUpdateNode.mock.calls.find(
      (call: unknown[]) => call[0] === 'node2' && (call[1] as { parentId?: string }).parentId
    )
    const node3Update = mockUpdateNode.mock.calls.find(
      (call: unknown[]) => call[0] === 'node3' && (call[1] as { parentId?: string }).parentId
    )
    expect(node1Update).toBeDefined()
    expect(node2Update).toBeDefined() // Groups CAN be nested
    expect(node3Update).toBeDefined()
  })

  it('should cancel group mode and clear selection', () => {
    mockGetRFNodes.mockReturnValue([])

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    act(() => {
      result.current.handleToggleGroupMode()
    })

    act(() => {
      result.current.handleGroupModeTap('node1')
      result.current.handleGroupModeTap('node2')
    })

    expect(result.current.groupModeNodes.size).toBe(2)

    act(() => {
      result.current.handleCancelGroupMode()
    })

    expect(result.current.groupMode).toBe(false)
    expect(result.current.groupModeNodes.size).toBe(0)
  })

  it('should exit group mode after creating a group', () => {
    const testNodes = [
      { id: 'node1', type: 'box', position: { x: 0, y: 0 }, width: 200, height: 100 },
      { id: 'node2', type: 'box', position: { x: 300, y: 0 }, width: 200, height: 100 },
    ]
    mockGetRFNodes.mockReturnValue(testNodes)

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    act(() => {
      result.current.handleToggleGroupMode()
    })

    act(() => {
      result.current.handleGroupModeTap('node1')
      result.current.handleGroupModeTap('node2')
    })

    act(() => {
      result.current.handleConfirmGroup()
    })

    expect(result.current.groupMode).toBe(false)
    expect(result.current.groupModeNodes.size).toBe(0)
  })
  it('should prevent double submission when handleConfirmGroup is called multiple times rapidly', () => {
    const testNodes = [
      { id: 'node1', type: 'box', position: { x: 0, y: 0 }, width: 200, height: 100 },
      { id: 'node2', type: 'box', position: { x: 300, y: 0 }, width: 200, height: 100 },
    ]
    mockGetRFNodes.mockReturnValue(testNodes)

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    act(() => {
      result.current.handleToggleGroupMode()
    })

    act(() => {
      result.current.handleGroupModeTap('node1')
      result.current.handleGroupModeTap('node2')
    })

    // Simulate double click
    act(() => {
      result.current.handleConfirmGroup()
      result.current.handleConfirmGroup()
    })

    // Should only be called once
    expect(mockAddNode).toHaveBeenCalledTimes(1)
  })

  it('should allow creating a second group after the first one completes', async () => {
    const testNodes = [
      { id: 'node1', type: 'box', position: { x: 0, y: 0 }, width: 200, height: 100 },
      { id: 'node2', type: 'box', position: { x: 300, y: 0 }, width: 200, height: 100 },
    ]
    mockGetRFNodes.mockReturnValue(testNodes)

    const { result } = renderHook(() =>
      useGroupModeHandlers({
        addNode: mockAddNode,
        reparentNode: mockReparentNode,
        setNodeData: mockSetNodeData,
        getRFNodes: mockGetRFNodes,
      })
    )

    // Create Group 1
    act(() => {
      result.current.handleToggleGroupMode()
    })
    act(() => {
      result.current.handleGroupModeTap('node1')
      result.current.handleGroupModeTap('node2')
    })
    act(() => {
      result.current.handleConfirmGroup()
    })

    expect(mockAddNode).toHaveBeenCalledTimes(1)
    expect(result.current.groupMode).toBe(false)

    // Wait for timeout (though useEffect handles lock reset immediately on groupMode change)
    await new Promise((resolve) => setTimeout(resolve, 60))

    // Create Group 2
    act(() => {
      result.current.handleToggleGroupMode()
    })
    act(() => {
      result.current.handleGroupModeTap('node1')
      result.current.handleGroupModeTap('node2')
    })
    act(() => {
      result.current.handleConfirmGroup()
    })

    expect(mockAddNode).toHaveBeenCalledTimes(2)
  })
})
