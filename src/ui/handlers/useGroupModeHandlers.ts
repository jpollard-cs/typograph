import { Node } from '@xyflow/react'
import { useState, useCallback, useRef, useEffect } from 'react'

import { calculateGroupBoundsAbsolute } from '../../core/calculateGroupBounds'
import { cryptoRandomId } from '../../core/history'
import { NodeUpdatePatch } from '../hooks/useGroupAutoResize'

/**
 * Input parameters for adding a new node
 */
interface AddNodeInput {
  id: string
  type: string
  label: string
  parentId?: string
  position: { x: number; y: number }
  data: Record<string, unknown>
}

interface BatchNodeUpdate {
  nodeId: string
  patch: NodeUpdatePatch
}

export interface UseGroupModeHandlersOptions {
  addNode: (node: AddNodeInput) => void
  updateNode: (id: string, patch: NodeUpdatePatch) => void
  batchUpdateNodes?: (updates: BatchNodeUpdate[]) => void
  createGroupWithChildren?: (
    groupProps: {
      id: string
      position: { x: number; y: number }
      data?: unknown
      type?: string
      label?: string
      parentId?: string
    },
    childUpdates: Array<{
      nodeId: string
      position: { x: number; y: number }
    }>
  ) => boolean
  getRFNodes: () => Node[]
  onGroupCreated?: () => void // Optional callback when a group is created
}

export interface UseGroupModeHandlersReturn {
  groupMode: boolean
  groupModeNodes: Set<string>
  handleToggleGroupMode: () => void
  handleGroupModeTap: (nodeId: string) => void
  handleConfirmGroup: () => void
  handleCancelGroupMode: () => void
  setGroupMode: (mode: boolean) => void
}

/**
 * Custom hook for group mode state and handlers
 * Manages the UI state for creating groups via click/tap selection
 */
export function useGroupModeHandlers({
  addNode,
  updateNode,
  batchUpdateNodes,
  createGroupWithChildren,
  getRFNodes,
  onGroupCreated,
}: UseGroupModeHandlersOptions): UseGroupModeHandlersReturn {
  const [groupMode, setGroupMode] = useState(false)
  const [groupModeNodes, setGroupModeNodes] = useState<Set<string>>(new Set())

  // Keep a ref to getRFNodes to avoid stale closures
  const getRFNodesRef = useRef(getRFNodes)
  getRFNodesRef.current = getRFNodes

  const handleGroupModeTap = useCallback(
    (nodeId: string) => {
      if (!groupMode) return

      setGroupModeNodes((prev) => {
        const next = new Set(prev)
        if (next.has(nodeId)) {
          next.delete(nodeId)
        } else {
          next.add(nodeId)
        }
        return next
      })
    },
    [groupMode]
  )

  // Ref to prevent double submission (race condition on double click)
  const isCreatingGroup = useRef(false)

  // Reset lock when group mode is exited
  useEffect(() => {
    if (!groupMode) {
      isCreatingGroup.current = false
    }
  }, [groupMode])

  const handleConfirmGroup = useCallback(() => {
    if (groupModeNodes.size < 2) return
    if (isCreatingGroup.current) return

    isCreatingGroup.current = true

    const rfNodes = getRFNodesRef.current()
    // Initial filter: Get all selected nodes (including groups)
    const candidates = rfNodes.filter((n: Node) => groupModeNodes.has(n.id))

    // Helper map for hierarchy check
    const rfNodesMap = new Map(rfNodes.map((n: Node) => [n.id, n]))

    // Filter out nodes if their parent (or any ancestor) is also selected
    // This allows grouping a Group + Sibling Node, but prevents flattening children of that Group
    const selectedNodes = candidates.filter((node: Node) => {
      let current: Node | undefined = node
      while (current?.parentId) {
        if (groupModeNodes.has(current.parentId)) {
          return false
        }
        current = rfNodesMap.get(current.parentId)
        if (!current) break
      }
      return true
    })

    if (selectedNodes.length < 2) {
      isCreatingGroup.current = false
      return
    }

    // Helper to get absolute position (accounts for parent hierarchy)
    const getAbsolutePosition = (node: Node) => {
      let x = node.position.x
      let y = node.position.y
      let current: Node | undefined = node

      // Walk up the parent chain to calculate absolute position
      while (current?.parentId) {
        const parent = rfNodesMap.get(current.parentId)
        if (!parent) break
        x += parent.position.x
        y += parent.position.y
        current = parent
      }

      return { x, y }
    }

    // Calculate bounding box using calculateGroupBounds utility
    const PADDING = 40
    const HEADER_HEIGHT = 40

    // Convert selected nodes to absolute coordinates for bounds calculation
    const nodesWithAbsolutePos = selectedNodes.map((node: Node) => {
      const absPos = getAbsolutePosition(node)
      const width = node.measured?.width ?? node.width ?? 100
      const height = node.measured?.height ?? node.height ?? 60

      return {
        position: absPos,
        width,
        height,
      }
    })

    // Find the top-left corner to position the group
    const minX = Math.min(...nodesWithAbsolutePos.map((n) => n.position.x))
    const minY = Math.min(...nodesWithAbsolutePos.map((n) => n.position.y))
    const groupPosition = { x: minX - PADDING, y: minY - PADDING - HEADER_HEIGHT }

    // Calculate bounds (this handles padding and minimum dimensions)
    const bounds = calculateGroupBoundsAbsolute(
      nodesWithAbsolutePos,
      groupPosition,
      PADDING,
      200, // minWidth
      150 + HEADER_HEIGHT // minHeight (content minimum + header)
    )

    const groupWidth = Math.ceil(bounds.width)
    // Ensure height allows for internal padding and header
    const groupHeight = Math.ceil(bounds.height + HEADER_HEIGHT)

    // Check for common parent (to support nested grouping)
    // If all selected nodes share the same parent, the new group should also be inside that parent
    const firstParentId = selectedNodes[0]?.parentId
    const allHaveSameParent = selectedNodes.every((n: Node) => n.parentId === firstParentId)
    const commonParentId = allHaveSameParent ? firstParentId : undefined

    let groupX = minX - PADDING
    let groupY = minY - PADDING - HEADER_HEIGHT

    // If nested, convert Absolute World Position to Relative Parent Position
    if (commonParentId) {
      const parentNode = rfNodesMap.get(commonParentId)
      if (parentNode) {
        const parentAbsPos = getAbsolutePosition(parentNode)
        groupX -= parentAbsPos.x
        groupY -= parentAbsPos.y
      }
    }

    // Create group node with explicit dimensions
    const groupId = cryptoRandomId()

    // Build child updates with relative positions
    const childUpdates = selectedNodes.map((node: Node) => {
      const absPos = getAbsolutePosition(node)
      const relativeX = absPos.x - (minX - PADDING)
      const relativeY = absPos.y - (minY - PADDING - HEADER_HEIGHT)

      return {
        nodeId: node.id,
        position: { x: relativeX, y: relativeY },
      }
    })

    // Use atomic createGroupWithChildren if available (preferred)
    if (createGroupWithChildren) {
      const created = createGroupWithChildren(
        {
          id: groupId,
          type: 'group',
          label: 'New Group',
          parentId: commonParentId,
          position: { x: groupX, y: groupY },
          data: {
            width: groupWidth,
            height: groupHeight,
          },
        },
        childUpdates
      )

      if (!created) {
        isCreatingGroup.current = false
        return
      }

      // Call callback if provided
      if (onGroupCreated) {
        onGroupCreated()
      }
    } else {
      // Fallback to two-phase approach
      const groupNode = {
        id: groupId,
        type: 'group',
        zIndex: -10,
        label: 'New Group',
        parentId: commonParentId,
        position: { x: groupX, y: groupY },
        data: {
          width: groupWidth,
          height: groupHeight,
        },
      }

      addNode(groupNode)

      setTimeout(() => {
        const updates: BatchNodeUpdate[] = [
          {
            nodeId: groupId,
            patch: { data: { width: groupWidth, height: groupHeight } },
          },
        ]

        childUpdates.forEach((child) => {
          updates.push({
            nodeId: child.nodeId,
            patch: {
              parentId: groupId,
              position: child.position,
            },
          })
        })

        if (batchUpdateNodes) {
          batchUpdateNodes(updates)
        } else {
          updates.forEach((u) => updateNode(u.nodeId, u.patch))
        }

        if (onGroupCreated) {
          onGroupCreated()
        }
      }, 50)
    }

    // Exit group mode
    setGroupMode(false)
    setGroupModeNodes(new Set())
  }, [
    groupModeNodes,
    addNode,
    updateNode,
    batchUpdateNodes,
    createGroupWithChildren,
    onGroupCreated,
  ])

  const handleCancelGroupMode = useCallback(() => {
    setGroupMode(false)
    setGroupModeNodes(new Set())
  }, [])

  const handleToggleGroupMode = useCallback(() => {
    setGroupMode((prev) => {
      const nextMode = !prev
      if (nextMode) {
        // Entering group mode: Pre-select currently selected nodes
        // We use a timeout to ensuring we catch the latest selection state if prompted from a UI action
        // that might have transiently affected focus
        setTimeout(() => {
          const rfNodes = getRFNodesRef.current()
          const selected = rfNodes.filter((n) => n.selected).map((n) => n.id)
          if (selected.length > 0) {
            setGroupModeNodes(new Set(selected))
          }
        }, 50)
      } else {
        setGroupModeNodes(new Set())
      }
      return nextMode
    })
  }, [])

  return {
    groupMode,
    groupModeNodes,
    handleToggleGroupMode,
    handleGroupModeTap,
    handleConfirmGroup,
    handleCancelGroupMode,
    setGroupMode,
  }
}
