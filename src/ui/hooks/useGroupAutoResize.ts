import { Node, useReactFlow, type OnNodeDrag } from '@xyflow/react'
import React, { useCallback } from 'react'

import { Bounds, calculateNormalizationShift } from '../utils/groupContainmentUtils'

/**
 * Intent set applied by group auto-resize.
 */
export interface NodeUpdatePatch {
  position?: { x: number; y: number }
  data?: Record<string, unknown>
}

type NodeDragEvent = Parameters<OnNodeDrag<Node>>[0]

export interface UseGroupAutoResizeOptions {
  moveNode: (id: string, x: number, y: number) => void
  setNodeData: (id: string, data: Record<string, unknown>) => void
  getRFNodes: () => Node[]
  nodes: Node[]
}

const PADDING = 40
const HEADER_HEIGHT = 40
const MIN_WIDTH = 200
const MIN_HEIGHT = 150

/**
 * Get dimensions from a node, checking multiple sources
 */
function getNodeDimensions(node: Node): { width: number; height: number } {
  const nodeData = node.data as { width?: number; height?: number } | undefined
  const getDim = (val: unknown): number | undefined => {
    if (typeof val === 'number') return val
    if (typeof val === 'string' && !isNaN(parseFloat(val))) return parseFloat(val)
    return undefined
  }

  const styleW = getDim(node.style?.width)
  const styleH = getDim(node.style?.height)

  return {
    width: node.measured?.width ?? node.width ?? nodeData?.width ?? styleW ?? 200,
    height: node.measured?.height ?? node.height ?? nodeData?.height ?? styleH ?? 150,
  }
}

/**
 * Convert a node to bounds object
 */
function nodeToBounds(node: Node): Bounds {
  const dims = getNodeDimensions(node)
  return {
    x: node.position.x,
    y: node.position.y,
    width: dims.width,
    height: dims.height,
  }
}

export function useGroupAutoResize({
  moveNode,
  setNodeData,
  getRFNodes,
  nodes,
}: UseGroupAutoResizeOptions) {
  const { isNodeIntersecting: _isNodeIntersecting } = useReactFlow()

  /**
   * Check if a group needs to be resized based on its children's positions.
   *
   * Algorithm:
   * 1. Calculate bounding box of all children
   * 2. Determine if children need to be shifted into positive space
   * 3. Calculate target group dimensions
   * 4. Apply updates if dimensions changed significantly
   * 5. Recursively check parent groups
   */
  const checkGroupResize = useCallback(
    (
      parentNodeId: string,
      allNodesMap: Map<string, Node>,
      options: {
        allowShrink?: boolean
        skipPositionShifts?: boolean
        ignoreIds?: Set<string>
      } = {},
      _draggedNodeId?: string
    ) => {
      const { allowShrink = true, skipPositionShifts = false, ignoreIds } = options

      const parent = allNodesMap.get(parentNodeId)
      if (!parent || parent.type !== 'group') return

      // Skip resize if explicitly collapsed
      const parentData = parent.data as Record<string, unknown> | undefined
      if (parentData && parentData.expanded === false) return

      const children = Array.from(allNodesMap.values()).filter((n) => {
        if (ignoreIds && ignoreIds.has(n.id)) return false
        const data = n.data as { isEscaping?: boolean }
        return n.parentId === parentNodeId && !data?.isEscaping
      })

      // Get current group dimensions
      const groupDims = getNodeDimensions(parent)
      const groupWidth = groupDims.width
      const groupHeight = groupDims.height

      // If no children, shrink to minimum if allowed
      if (children.length === 0) {
        if (allowShrink && (groupWidth !== MIN_WIDTH || groupHeight !== MIN_HEIGHT)) {
          setNodeData(parentNodeId, { ...parent.data, width: MIN_WIDTH, height: MIN_HEIGHT })
        }
        return
      }

      // Calculate children bounds
      const childBounds = children.map(nodeToBounds)

      // Calculate if children need to be shifted to stay in valid coordinate space
      // This handles expansion LEFT/UP (children in negative space)
      const { childShift, groupPositionDelta } = calculateNormalizationShift(
        childBounds,
        PADDING,
        HEADER_HEIGHT
      )

      // BIDIRECTIONAL SHRINK-BACK: Also check if children are too far right/down
      // This allows the group to shrink back when dragging a child back toward center
      // BUT skip this during active drag (skipPositionShifts) to prevent anchor drift
      const shrinkBackShift = { x: 0, y: 0 }
      const shrinkBackGroupDelta = { x: 0, y: 0 }

      if (allowShrink && !skipPositionShifts && childShift.x === 0 && childShift.y === 0) {
        // No left/up expansion needed - check if we can shrink back
        let minX = Infinity
        let minY = Infinity

        for (const child of childBounds) {
          minX = Math.min(minX, child.x)
          minY = Math.min(minY, child.y)
        }

        const expectedMinX = PADDING
        const expectedMinY = PADDING + HEADER_HEIGHT

        // If children are further right/down than expected, we can "tighten" the layout
        // by shifting children left/up and moving the group right/down
        const excessX = minX - expectedMinX
        const excessY = minY - expectedMinY

        if (excessX > 5) {
          // Threshold to avoid micro-adjustments
          shrinkBackShift.x = -excessX
          shrinkBackGroupDelta.x = excessX // Move group right
        }
        if (excessY > 5) {
          shrinkBackShift.y = -excessY
          shrinkBackGroupDelta.y = excessY // Move group down
        }
      }

      // Combine expansion shift with shrink-back shift
      // BUT if skipPositionShifts is true (active drag), zero them out to keep anchor fixed
      const finalChildShift = skipPositionShifts
        ? { x: 0, y: 0 }
        : {
            x: childShift.x + shrinkBackShift.x,
            y: childShift.y + shrinkBackShift.y,
          }
      const finalGroupDelta = skipPositionShifts
        ? { x: 0, y: 0 }
        : {
            x: groupPositionDelta.x + shrinkBackGroupDelta.x,
            y: groupPositionDelta.y + shrinkBackGroupDelta.y,
          }

      // Calculate the required group dimensions after shifting
      // When skipPositionShifts is true, we also need to account for negative coordinates
      // by expanding the dimension to cover from min to max
      let minX = 0 // Default: children start at 0
      let minY = 0
      let maxX = -Infinity
      let maxY = -Infinity

      for (const child of childBounds) {
        const shiftedLeft = child.x + finalChildShift.x
        const shiftedTop = child.y + finalChildShift.y
        const shiftedRight = shiftedLeft + child.width
        const shiftedBottom = shiftedTop + child.height

        // Track min to handle negative coordinates (LEFT/UP expansion)
        if (skipPositionShifts) {
          if (shiftedLeft < minX) minX = shiftedLeft
          if (shiftedTop < minY) minY = shiftedTop
        }

        if (shiftedRight > maxX) maxX = shiftedRight
        if (shiftedBottom > maxY) maxY = shiftedBottom
      }

      // Target dimensions = span from min to max + padding on both sides
      // When minX/minY is negative, this adds extra dimension to cover them
      let targetWidth = Math.max(MIN_WIDTH, maxX - minX + 2 * PADDING)
      let targetHeight = Math.max(MIN_HEIGHT, maxY - minY + 2 * PADDING)

      // If shrinking is not allowed, only grow
      if (!allowShrink) {
        targetWidth = Math.max(targetWidth, groupWidth)
        targetHeight = Math.max(targetHeight, groupHeight)
      }

      // Check if anything changed significantly
      const isSignificant = (val: number) => Math.abs(val) > 1
      const widthChanged = isSignificant(targetWidth - groupWidth)
      const heightChanged = isSignificant(targetHeight - groupHeight)
      const needsShift = isSignificant(finalChildShift.x) || isSignificant(finalChildShift.y)

      if (!widthChanged && !heightChanged && !needsShift) {
        return // Nothing to do
      }

      // Prepare updates
      const updates: Record<string, NodeUpdatePatch> = {}

      // If children need shifting (expansion OR shrink-back)
      if (needsShift) {
        // Shift all children
        children.forEach((child) => {
          updates[child.id] = {
            position: {
              x: child.position.x + finalChildShift.x,
              y: child.position.y + finalChildShift.y,
            },
          }
        })

        // Shift parent position (expand left/up OR shrink right/down)
        if (isSignificant(finalGroupDelta.x) || isSignificant(finalGroupDelta.y)) {
          updates[parentNodeId] = {
            position: {
              x: parent.position.x + finalGroupDelta.x,
              y: parent.position.y + finalGroupDelta.y,
            },
          }
        }
      }

      // Update dimensions
      if (widthChanged || heightChanged) {
        updates[parentNodeId] = {
          ...(updates[parentNodeId] || {}),
          data: { ...parent.data, width: targetWidth, height: targetHeight },
        }
      }

      // Apply all updates
      Object.keys(updates).forEach((id) => {
        const next = updates[id]
        if (next.position) {
          moveNode(id, next.position.x, next.position.y)
        }
        if (next.data) {
          setNodeData(id, next.data)
        }
      })

      // Update the map with new parent dimensions for recursive check
      if (parent.parentId && (widthChanged || heightChanged || needsShift)) {
        const updatedParent = {
          ...parent,
          ...updates[parentNodeId],
          width: targetWidth,
          height: targetHeight,
          measured: { width: targetWidth, height: targetHeight },
          data: { ...parent.data, width: targetWidth, height: targetHeight },
        }
        if (updates[parentNodeId]?.position) {
          updatedParent.position = updates[parentNodeId].position
        }
        allNodesMap.set(parentNodeId, updatedParent as Node)

        // Recursively check parent
        checkGroupResize(parent.parentId, allNodesMap, options)
      }
    },
    [moveNode, setNodeData]
  )

  /**
   * Called during node drag to expand group if needed
   */
  const onNodeDrag = useCallback(
    (_: NodeDragEvent, node: Node, nodes: Node[], isEscaping = false) => {
      if (!node.parentId) return

      const allNodes = getRFNodes()
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))
      // Use the dragged node's current position
      allNodesMap.set(node.id, node)

      // If escaping, we should IGNORE all currently dragged nodes from the bounds calculation
      // This ensures the group stops expanding to contain them, allowing detachment.
      const ignoreIds = isEscaping ? new Set(nodes.map((n) => n.id)) : undefined

      // During drag: allow dimension changes AND position shifts to support Left/Up expansion
      // We MUST include the dragged node (undefined for excludeNodeId) so its position triggers the resize/shift
      checkGroupResize(node.parentId, allNodesMap, {
        allowShrink: true,
        skipPositionShifts: false,
        ignoreIds,
      })
    },
    [checkGroupResize, getRFNodes]
  )

  /**
   * ============================================================================
   * REACTIVE RESIZE TRIGGER
   * ============================================================================
   *
   * This effect watches for changes that should trigger group resize:
   *
   * 1. PARENT CHANGES: When a node's parentId changes (reparenting/detachment)
   *    - The old parent may need to shrink
   *    - The new parent may need to expand
   *
   * 2. DIMENSION CHANGES: When a child node's size changes (expand/collapse)
   *    - If a BoxNode inside a group expands, the group should grow to contain it
   *    - If it collapses, the group should shrink-wrap back
   *
   * We track both parentId AND dimensions for each node. When either changes,
   * we mark that node's parent as needing a resize check.
   *
   * The resize is debounced via requestAnimationFrame + setTimeout to allow
   * React Flow to complete its measurement cycle before we calculate new bounds.
   * ============================================================================
   */
  interface NodeState {
    parentId: string | undefined
    width: number
    height: number
  }

  const prevNodesRef = React.useRef<Map<string, NodeState>>(new Map())

  React.useEffect(() => {
    const newMap = new Map<string, NodeState>()
    const changedParents = new Set<string>()

    nodes.forEach((n) => {
      const dims = getNodeDimensions(n)
      const newState: NodeState = {
        parentId: n.parentId,
        width: dims.width,
        height: dims.height,
      }
      newMap.set(n.id, newState)

      const prevState = prevNodesRef.current.get(n.id)

      // Case 1: parentId changed (reparenting)
      if (prevState?.parentId !== n.parentId) {
        if (prevState?.parentId) changedParents.add(prevState.parentId)
        if (n.parentId) changedParents.add(n.parentId)
      }

      // Case 2: Dimensions changed while inside a group (child expanded/collapsed)
      // Only trigger if the node has a parent AND dimensions changed significantly
      if (
        n.parentId &&
        prevState &&
        prevState.parentId === n.parentId // Same parent (not a reparent)
      ) {
        const diffW = Math.abs(prevState.width - dims.width)
        const diffH = Math.abs(prevState.height - dims.height)

        // OSCILLATION FIX: Ignore exactly 60px changes (known loop bug likely due to Header/Padding mismatch)
        const isOscillation = Math.abs(diffW - 60) < 1 || Math.abs(diffH - 60) < 1

        if ((diffW > 5 || diffH > 5) && !isOscillation) {
          changedParents.add(n.parentId)
        }
      }
    })

    // Case 3: Node was deleted - its old parent may need to shrink
    prevNodesRef.current.forEach((state, id) => {
      if (!newMap.has(id) && state.parentId) {
        changedParents.add(state.parentId)
      }
    })

    prevNodesRef.current = newMap

    if (changedParents.size > 0) {
      // Use requestAnimationFrame + setTimeout to allow React Flow to measure new nodes
      // This is critical for reparenting: the node needs measured dimensions before resize
      requestAnimationFrame(() => {
        setTimeout(() => {
          const currentNodes = nodes // Use current nodes from closure
          const allNodesMap = new Map(currentNodes.map((n) => [n.id, n]))
          changedParents.forEach((pid) => {
            checkGroupResize(pid, allNodesMap, { allowShrink: true })
          })
        }, 50)
      })
    }
  }, [nodes, checkGroupResize])

  /**
   * Manually trigger resize for a specific group
   */
  const resizeGroup = useCallback(
    (groupId: string) => {
      const allNodes = getRFNodes()
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))
      checkGroupResize(groupId, allNodesMap, { allowShrink: true })
    },
    [checkGroupResize, getRFNodes]
  )

  /**
   * Called when drag stops
   */
  const onNodeDragStop = useCallback(
    (_: NodeDragEvent, node: Node, _nodes: Node[]) => {
      if (!node.parentId) return

      const allNodes = getRFNodes()
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))
      allNodesMap.set(node.id, node)

      // On drag stop: allow shrink
      checkGroupResize(node.parentId, allNodesMap, { allowShrink: true })
    },
    [checkGroupResize, getRFNodes]
  )

  return { onNodeDrag, onNodeDragStop, resizeGroup }
}
