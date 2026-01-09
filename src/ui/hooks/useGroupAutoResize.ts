import { Node, useReactFlow } from '@xyflow/react'
import React, { useCallback } from 'react'

import { Bounds, calculateNormalizationShift } from '../utils/groupContainmentUtils'

/**
 * Patch object for updating a node via domainUpdateNode
 */
export interface NodeUpdatePatch {
  position?: { x: number; y: number }
  data?: Record<string, unknown>
  parentId?: string | null
  label?: string
}

export interface UseGroupAutoResizeOptions {
  domainUpdateNode: (id: string, patch: NodeUpdatePatch) => void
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
  domainUpdateNode,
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
      options: { allowShrink?: boolean; skipPositionShifts?: boolean } = {},
      _draggedNodeId?: string
    ) => {
      const { allowShrink = true, skipPositionShifts = false } = options

      const parent = allNodesMap.get(parentNodeId)
      if (!parent || parent.type !== 'group') return

      // Skip resize if explicitly collapsed
      const parentData = parent.data as Record<string, unknown> | undefined
      if (parentData && parentData.expanded === false) return

      const children = Array.from(allNodesMap.values()).filter((n) => n.parentId === parentNodeId)

      // Skip if any children are not yet initialized (no dimensions)
      // This prevents issues with unmeasured nodes, but we use getNodeDimensions
      // to accept explicit width/height as valid initialization
      const hasUninitializedChildren = children.some((child) => {
        const dims = getNodeDimensions(child)
        return !dims.width || !dims.height
      })
      if (hasUninitializedChildren) {
        return // Wait for React Flow to initialize nodes
      }

      // Get current group dimensions
      const groupDims = getNodeDimensions(parent)
      const groupWidth = groupDims.width
      const groupHeight = groupDims.height

      // If no children, shrink to minimum if allowed
      if (children.length === 0) {
        if (allowShrink && (groupWidth !== MIN_WIDTH || groupHeight !== MIN_HEIGHT)) {
          domainUpdateNode(parentNodeId, {
            data: { ...parent.data, width: MIN_WIDTH, height: MIN_HEIGHT },
          })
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
        domainUpdateNode(id, updates[id])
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
    [domainUpdateNode]
  )

  /**
   * Called during node drag to expand group if needed
   */
  const onNodeDrag = useCallback(
    (_: React.MouseEvent, node: Node, _nodes: Node[]) => {
      if (!node.parentId) return

      const allNodes = getRFNodes()
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))
      // Use the dragged node's current position
      allNodesMap.set(node.id, node)

      // During drag: allow dimension changes but NOT position shifts (prevents anchor drift)
      checkGroupResize(
        node.parentId,
        allNodesMap,
        { allowShrink: true, skipPositionShifts: true },
        node.id
      )
    },
    [checkGroupResize, getRFNodes]
  )

  /**
   * Watch for parentId changes to trigger resize
   */
  const prevNodesRef = React.useRef<Map<string, string | undefined>>(new Map())

  React.useEffect(() => {
    const newMap = new Map<string, string | undefined>()
    const changedParents = new Set<string>()

    nodes.forEach((n) => {
      newMap.set(n.id, n.parentId)
      const prevParent = prevNodesRef.current.get(n.id)
      if (prevParent !== n.parentId) {
        if (prevParent) changedParents.add(prevParent)
        if (n.parentId) changedParents.add(n.parentId)
      }
    })

    prevNodesRef.current.forEach((pid, id) => {
      if (!newMap.has(id) && pid) {
        changedParents.add(pid)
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
    (_: React.MouseEvent, node: Node, _nodes: Node[]) => {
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
