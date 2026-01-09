import { Node } from '@xyflow/react'
import { useState, useCallback, useRef } from 'react'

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

export interface UseGroupModeHandlersOptions {
  domainAddNode: (node: AddNodeInput) => void
  domainUpdateNode: (id: string, patch: NodeUpdatePatch) => void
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
  domainAddNode,
  domainUpdateNode,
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

  const handleConfirmGroup = useCallback(() => {
    if (groupModeNodes.size < 2) return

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
          console.log(
            '[GroupMode] Excluding descendant',
            node.id,
            'because ancestor',
            current.parentId,
            'is selected'
          )
          return false
        }
        current = rfNodesMap.get(current.parentId)
        if (!current) break
      }
      return true
    })

    if (selectedNodes.length < 2) return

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

      console.log('[GroupMode] Node', node.id, 'AbsPos:', absPos, 'Size:', width, height)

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

    console.log(
      '[GroupMode] Group Dimensions:',
      groupWidth,
      groupHeight,
      'Origin:',
      minX - PADDING,
      minY - PADDING - HEADER_HEIGHT
    )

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
    const groupNode = {
      id: groupId,
      type: 'group',
      label: 'New Group',
      parentId: commonParentId, // Set parentId if nested
      position: { x: groupX, y: groupY },
      data: {
        width: groupWidth,
        height: groupHeight,
      },
    }

    // Add the group node first
    domainAddNode(groupNode)

    // Use a timeout to ensure the group node is fully registered before updating children
    // This prevents race conditions where children are updated before parent exists in React Flow
    setTimeout(() => {
      // Update group dimensions explicitly
      domainUpdateNode(groupId, {
        data: { width: groupWidth, height: groupHeight },
      })

      // Update selected nodes to be children of the group
      // Their positions need to be relative to the group
      selectedNodes.forEach((node: Node) => {
        const absPos = getAbsolutePosition(node)
        const relativeX = absPos.x - (minX - PADDING)
        // Fix: Relative Y is simply absPos.y - originY. OriginY is (minY - PADDING - HEADER_HEIGHT).
        // So relativeY = absPos.y - (minY - PADDING - HEADER_HEIGHT).
        // This puts the top-most node at (PADDING + HEADER_HEIGHT) relative to group top, which is correct (below header).
        const relativeY = absPos.y - (minY - PADDING - HEADER_HEIGHT)

        console.log('[GroupMode] Moving Child', node.id, 'to Relative:', relativeX, relativeY)

        domainUpdateNode(node.id, {
          parentId: groupId,
          position: { x: relativeX, y: relativeY },
        })
      })

      // Call callback if provided
      if (onGroupCreated) {
        onGroupCreated()
      }
    }, 50)

    // Exit group mode
    setGroupMode(false)
    setGroupModeNodes(new Set())
  }, [groupModeNodes, domainAddNode, domainUpdateNode, onGroupCreated])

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
          const currentNodes = getRFNodesRef.current()
          const selected = currentNodes.filter((n) => n.selected).map((n) => n.id)
          if (selected.length > 0) {
            setGroupModeNodes(new Set(selected))
          }
        }, 0)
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
