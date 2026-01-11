import { Node, XYPosition, useReactFlow } from '@xyflow/react'
import React, { useState, useCallback } from 'react'

import { wouldCreateContainmentCycle } from '../../core/dagUtils'
import { NodeUpdatePatch } from '../hooks/useGroupAutoResize'
import { calculateOverlapPercentage, shouldDetach } from '../utils/groupContainmentUtils'

import type { Node as DomainNode } from '../../modules/diagram/domain/models/Node'

const HEADER_HEIGHT = 40

export interface UseDragGroupingOptions {
  updateNode: (id: string, patch: NodeUpdatePatch) => void
  getRFNodes: () => Node[]
  resizeGroup?: (groupId: string) => void // Callback to trigger resize after reparenting
}

export interface UseDragGroupingReturn {
  dragTargetGroupId: string | null
  dragLeavingGroupId: string | null
  onNodeDragStart: (event: React.MouseEvent, node: Node, nodes: Node[]) => void
  onNodeDrag: (event: React.MouseEvent, node: Node, nodes: Node[]) => boolean | void
  onNodeDragStop: (event: React.MouseEvent, node: Node, nodes: Node[]) => boolean | void
}

export function useDragGrouping({
  updateNode,
  getRFNodes,
}: UseDragGroupingOptions): UseDragGroupingReturn {
  const [dragTargetGroupId, setDragTargetGroupId] = useState<string | null>(null)
  const [dragLeavingGroupId, setDragLeavingGroupId] = useState<string | null>(null)

  /**
   * ============================================================================
   * EXPANSION FATIGUE SYSTEM
   * ============================================================================
   *
   * When a child is dragged toward a group edge, the group expands elastically.
   * However, if the user keeps pushing for too long (800ms), we assume they want
   * to LEAVE the group, not just expand it. At that point:
   * - allowResize becomes false → group stops expanding
   * - Child can now move beyond the group boundary
   * - On drag stop, if <50% overlap, child detaches
   *
   * This creates a "fatigue" mechanic: groups resist expansion briefly, then yield.
   * ============================================================================
   */
  const expansionState = React.useRef<{ startTime: number | null }>({ startTime: null })

  /**
   * ============================================================================
   * SNAPSHOT BOUNDS (Stable Detachment Reference)
   * ============================================================================
   *
   * We capture the parent group's bounds at DRAG START. This provides a stable
   * reference for:
   * - Detachment calculation (is child <50% inside ORIGINAL bounds?)
   * - Direction-aware expansion zones (don't shift zones as group expands)
   *
   * Without this, LEFT/UP expansion would cause the zone boundaries to shift
   * during the drag, leading to inconsistent behavior.
   * ============================================================================
   */
  const dragStartParentBounds = React.useRef<{
    id: string
    x: number
    y: number
    width: number
    height: number
  } | null>(null)

  /**
   * ============================================================================
   * MOTION INTENT DETECTION
   * ============================================================================
   *
   * Tracks recent cursor positions to detect "escape intent" - a deliberate,
   * fast, linear drag toward a group edge. This allows quick detachment without
   * waiting for the 800ms fatigue timer.
   *
   * Algorithm:
   * 1. Track last 5 cursor positions (~200ms window at ~40ms intervals)
   * 2. Calculate velocity vector from oldest to newest sample
   * 3. Calculate direction vector from group center to cursor
   * 4. Dot product (alignment) × speed = escape intent score
   * 5. If score > threshold, bypass fatigue timer
   *
   * Intuition: A slow, meandering drag = arranging within group
   *            A fast, straight drag toward edge = trying to escape
   * ============================================================================
   */
  const motionHistory = React.useRef<Array<{ x: number; y: number; time: number }>>([])

  // Use React Flow's native helpers
  const { getIntersectingNodes, screenToFlowPosition } = useReactFlow()

  // Helper: Validates if the React Flow internal state matches the expected parent
  const isParentInSync = useCallback(
    (node: Node, expectedParentId: string | undefined): boolean => {
      const rfNodes = getRFNodes()
      const rfNode = rfNodes.find((n) => n.id === node.id)
      return rfNode?.parentId === expectedParentId
    },
    [getRFNodes]
  )

  const onNodeDragStart = useCallback(
    (_: React.MouseEvent, node: Node, _nodes: Node[]) => {
      // Snapshot parent bounds at drag start for stable detachment calculation
      if (node.parentId) {
        const allNodes = getRFNodes()
        const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))
        const parent = allNodesMap.get(node.parentId)

        if (parent) {
          // Calculate parent absolute position
          let parentX = parent.position.x
          let parentY = parent.position.y
          let currentParentId = parent.parentId
          while (currentParentId) {
            const gp = allNodesMap.get(currentParentId)
            if (!gp) break
            parentX += gp.position.x
            parentY += gp.position.y
            currentParentId = gp.parentId
          }

          const parentData = parent.data as { width?: number; height?: number } | undefined
          dragStartParentBounds.current = {
            id: parent.id,
            x: parentX,
            y: parentY,
            width: parent.measured?.width ?? parentData?.width ?? parent.width ?? 200,
            height: parent.measured?.height ?? parentData?.height ?? parent.height ?? 150,
          }
        }
      } else {
        dragStartParentBounds.current = null
      }

      // Reset expansion state and motion history
      expansionState.current.startTime = null
      motionHistory.current = []
    },
    [getRFNodes]
  )

  const onNodeDrag = useCallback(
    (event: React.MouseEvent, node: Node, _nodes: Node[]) => {
      const allNodes = getRFNodes()
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))

      // Helper to get absolute position for the dragged node
      const getDraggedNodeAbsoluteRect = (n: Node) => {
        let x = n.position.x
        let y = n.position.y
        let currentParentId = n.parentId

        while (currentParentId) {
          const parent = allNodesMap.get(currentParentId)
          if (!parent) break
          x += parent.position.x
          y += parent.position.y
          currentParentId = parent.parentId
        }

        const nodeData = n.data as { width?: number; height?: number } | undefined
        const width = n.measured?.width ?? nodeData?.width ?? n.width ?? 200
        const height = n.measured?.height ?? nodeData?.height ?? n.height ?? 150

        return { x, y, width, height }
      }

      // Guard: Skip processing for uninitialized nodes (prevents React Flow error #015)
      // A node is uninitialized if it doesn't have measured dimensions yet
      // Return undefined to BLOCK resize (false = was handled, true = proceed with resize)
      if (!node.measured?.width || !node.measured?.height) {
        return undefined // Block all processing including resize until initialized
      }

      const nodeRect = getDraggedNodeAbsoluteRect(node)

      // 1. Find Potential Target Groups (excluding self and current parent)
      const intersections = getIntersectingNodes(nodeRect, true).filter(
        (n) => n.type === 'group' && n.id !== node.id && n.parentId !== node.id
      )

      // 2. Filter candidates (DAG Cycle Check)
      const candidates = intersections.filter((n) => {
        if (wouldCreateContainmentCycle(node.id, n.id, allNodes as unknown as DomainNode[])) {
          return false
        }
        return true
      })

      // 3. Sort by area ASCENDING (smallest overlapping group first)
      candidates.sort((a, b) => {
        const areaA = (a.measured?.width ?? a.width ?? 0) * (a.measured?.height ?? a.height ?? 0)
        const areaB = (b.measured?.width ?? b.width ?? 0) * (b.measured?.height ?? b.height ?? 0)
        return areaA - areaB
      })

      let bestTarget: string | null = null
      if (candidates.length > 0) {
        bestTarget = candidates[0].id
      }

      // Don't target the current parent
      if (bestTarget === node.parentId) {
        bestTarget = null
      }

      // 4. Check "Leaving Parent" status
      let leavingId: string | null = null
      let allowResize = true // Default to allowing resize

      if (node.parentId) {
        const parent = allNodesMap.get(node.parentId)
        if (parent) {
          // Calculate parent absolute position
          let parentX = parent.position.x
          let parentY = parent.position.y
          let currentParentId = parent.parentId
          while (currentParentId) {
            const gp = allNodesMap.get(currentParentId)
            if (!gp) break
            parentX += gp.position.x
            parentY += gp.position.y
            currentParentId = gp.parentId
          }

          const parentWidth = parent.measured?.width ?? parent.width ?? 200
          const parentHeight = parent.measured?.height ?? parent.height ?? 150

          /**
           * ============================================================================
           * CRDT-COMPATIBLE DETACHMENT LOGIC
           * ============================================================================
           *
           * Instead of using snapshot bounds (which become stale in collaborative
           * environments), we use LIVE overlap calculation:
           *
           * 1. Calculate what percentage of the child overlaps with the current group
           * 2. If overlap < 50%, start the fatigue timer
           * 3. If fatigue timer expires (800ms) OR high escape intent, mark for detachment
           *
           * This approach is CRDT-compatible because:
           * - It reacts to the current merged state, not a local snapshot
           * - It's eventually consistent across clients
           * - It handles concurrent modifications gracefully
           * ============================================================================
           */

          // Use snapshot bounds if available for stable detachment calculation
          // This prevents "infinite expansion" where the group grows with the node, eternally keeping it \"inside\"
          const referenceBounds = dragStartParentBounds.current || {
            x: parentX,
            y: parentY,
            width: parentWidth,
            height: parentHeight,
          }

          // Calculate child center in ABSOLUTE coordinates
          // nodeRect is already in absolute coordinates from getDraggedNodeAbsoluteRect
          const childCenterAbsolute = {
            x: nodeRect.x + nodeRect.width / 2,
            y: nodeRect.y + nodeRect.height / 2,
          }

          // Compare directly against snapshot bounds (no origin shift!)
          // The snapshot bounds are in absolute coordinates, captured at drag start
          // Compare directly against snapshot bounds (Strict 50% Area Rule)
          // The snapshot bounds are in absolute coordinates, captured at drag start
          const snapshotRect = {
            x: referenceBounds.x,
            y: referenceBounds.y,
            width: referenceBounds.width,
            height: referenceBounds.height,
          }

          // Calculate Intersection Area
          const ix = Math.max(nodeRect.x, snapshotRect.x)
          const iy = Math.max(nodeRect.y, snapshotRect.y)
          const íw = Math.min(nodeRect.x + nodeRect.width, snapshotRect.x + snapshotRect.width) - ix
          const ih =
            Math.min(nodeRect.y + nodeRect.height, snapshotRect.y + snapshotRect.height) - iy

          let intersectionArea = 0
          if (íw > 0 && ih > 0) {
            intersectionArea = íw * ih
          }

          const nodeArea = nodeRect.width * nodeRect.height
          const overlapRatio = nodeArea > 0 ? intersectionArea / nodeArea : 0

          // STRICT RULE: If < 50% of the node area is inside the original group snapshot, it's escaping.
          // This aligns with visual intuition: "Halfway out = Out"
          const isEscaping = overlapRatio < 0.5

          const isInsideGroup = !isEscaping

          // Update node data to signal GroupNode to stop auto-expanding for this node
          // We only update if state changed to avoid thrashing
          const currentIsEscaping = node.data?.isEscaping
          if (isEscaping !== currentIsEscaping) {
            updateNode(node.id, {
              data: { ...node.data, isEscaping },
            })
          }

          // Motion Intent Tracking
          const now = Date.now()
          let escapeIntent = 0

          if (event) {
            const cursorFlowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
            motionHistory.current.push({ x: cursorFlowPos.x, y: cursorFlowPos.y, time: now })

            if (motionHistory.current.length > 5) {
              motionHistory.current.shift()
            }

            // Calculate Escape Intent
            if (motionHistory.current.length >= 3) {
              const oldest = motionHistory.current[0]
              const newest = motionHistory.current[motionHistory.current.length - 1]
              const dt = (newest.time - oldest.time) / 1000

              if (dt > 0.05) {
                const vx = (newest.x - oldest.x) / dt
                const vy = (newest.y - oldest.y) / dt
                const speed = Math.sqrt(vx * vx + vy * vy)

                // Use snapshot center for consistent escape direction calculation
                const centerX = referenceBounds.x + referenceBounds.width / 2
                const centerY = referenceBounds.y + referenceBounds.height / 2
                const dx = cursorFlowPos.x - centerX
                const dy = cursorFlowPos.y - centerY
                const distFromCenter = Math.sqrt(dx * dx + dy * dy)

                // 200px/s threshold for escape intent (lower = more responsive)
                if (distFromCenter > 15 && speed > 200) {
                  const vnx = vx / speed
                  const vny = vy / speed
                  const dnx = dx / distFromCenter
                  const dny = dy / distFromCenter
                  // Alignment: 1.0 = moving directly away from center
                  const alignment = vnx * dnx + vny * dny
                  escapeIntent = Math.max(0, alignment) * Math.min(1, speed / 500)
                }
              }
            }
          }

          if (isInsideGroup) {
            // Child is mostly inside - allow expansion, reset fatigue
            expansionState.current.startTime = null
          } else {
            // Child is < 50% inside (Escaping)
            // STRICT RULE: Immediately block resize and flag for detachment.
            // We do NOT wait for fatigue timer or check speed.
            // If you are out, you are out.
            allowResize = false
            leavingId = parent.id
          }
        }
      }

      setDragTargetGroupId(bestTarget)
      setDragLeavingGroupId(leavingId)

      return allowResize
    },
    [getRFNodes, getIntersectingNodes, screenToFlowPosition]
  )

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, _node: Node, _nodes: Node[]) => {
      const targetGroupId = dragTargetGroupId
      const leavingGroupId = dragLeavingGroupId

      setDragTargetGroupId(null)
      setDragLeavingGroupId(null)

      if (targetGroupId === null && leavingGroupId === null) {
        return false
      }

      const allNodes = getRFNodes()
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))

      const getAbsolutePosition = (n: Node): XYPosition => {
        let x = n.position.x
        let y = n.position.y
        let current = n
        while (current.parentId) {
          const parent = allNodesMap.get(current.parentId)
          if (!parent) break
          x += parent.position.x
          y += parent.position.y
          current = parent
        }
        return { x, y }
      }

      // REPARENTING TO GROUP
      if (targetGroupId) {
        if (targetGroupId === _node.parentId) return false

        const domainNodes: DomainNode[] = allNodes.map(
          (n) =>
            ({
              id: n.id,
              type: n.type || 'box',
              label: n.data?.label || '',
              position: n.position,
              parentId: n.parentId,
            }) as unknown as DomainNode
        )

        if (wouldCreateContainmentCycle(_node.id, targetGroupId, domainNodes)) {
          return true
        }

        const group = allNodesMap.get(targetGroupId)
        if (!group) return false

        const absPos = getAbsolutePosition(_node)
        const groupAbsPos = getAbsolutePosition(group)

        const relX = absPos.x - groupAbsPos.x
        const relY = absPos.y - groupAbsPos.y

        updateNode(_node.id, {
          parentId: targetGroupId,
          position: { x: relX, y: relY },
          data: { nestingDepth: ((group.data?.nestingDepth as number) || 0) + 1 },
        })

        // Note: resizeGroup is triggered automatically by useEffect in useGroupAutoResize
        // watching for parentId changes - no need to call it explicitly here

        return true
      }

      // DETACHING FROM PARENT
      // Case 1: leavingGroupId was set during drag (fatigue expired or escape intent)
      // Case 2: Fallback - check live overlap at drag end, even if leavingGroupId wasn't set
      else if (_node.parentId) {
        if (!isParentInSync(_node, _node.parentId)) {
          return false
        }

        const parent = allNodesMap.get(_node.parentId)
        const nodeData = _node.data as { width?: number; height?: number } | undefined
        const width = _node.measured?.width ?? nodeData?.width ?? _node.width ?? 200
        const height = _node.measured?.height ?? nodeData?.height ?? _node.height ?? 150
        const { x, y } = getAbsolutePosition(_node)

        let shouldLeave = false
        if (parent) {
          // Use snapshot bounds for consistent detachment logic on drop
          // This prevents the "infinite expansion" trap where the group grew during drag
          // and now "contains" the node, preventing detachment.
          const snapshot =
            dragStartParentBounds.current && dragStartParentBounds.current.id === parent.id
              ? dragStartParentBounds.current
              : null

          if (snapshot) {
            // Strict Check against Snapshot
            const snapshotRect = {
              x: snapshot.x,
              y: snapshot.y + HEADER_HEIGHT,
              width: snapshot.width,
              height: Math.max(0, snapshot.height - HEADER_HEIGHT),
            }

            // Calculate Intersection Area
            const nodeRect = { x, y, width, height }
            const ix = Math.max(nodeRect.x, snapshotRect.x)
            const iy = Math.max(nodeRect.y, snapshotRect.y)
            const íw =
              Math.min(nodeRect.x + nodeRect.width, snapshotRect.x + snapshotRect.width) - ix
            const ih =
              Math.min(nodeRect.y + nodeRect.height, snapshotRect.y + snapshotRect.height) - iy

            let intersectionArea = 0
            if (íw > 0 && ih > 0) intersectionArea = íw * ih

            const nodeArea = width * height
            const overlapRatio = nodeArea > 0 ? intersectionArea / nodeArea : 0

            // Detach if < 50% overlap with ORIGINAL bounds
            shouldLeave = overlapRatio < 0.5
          } else {
            // Fallback to live check (should rarely happen if drag start captured correctly)
            const padding = 20
            const parentWidth = parent.measured?.width ?? parent.width ?? 200
            const parentHeight = parent.measured?.height ?? parent.height ?? 150
            const groupContentBounds = {
              x: 0,
              y: 0,
              width: parentWidth,
              height: parentHeight,
            }
            const childRelative = {
              x: x - parent.position.x,
              y: y - parent.position.y,
              width,
              height,
            }
            const overlap = calculateOverlapPercentage(childRelative, groupContentBounds)
            shouldLeave = shouldDetach(overlap)
          }
        }

        // Clean up the temporary isEscaping flag
        if (_node.data?.isEscaping) {
          updateNode(_node.id, { data: { ..._node.data, isEscaping: false } })
        }

        if (shouldLeave) {
          updateNode(_node.id, {
            parentId: null,
            position: { x, y },
            data: { nestingDepth: 0 },
          })
          return true
        }
      }

      return false
    },
    [dragTargetGroupId, dragLeavingGroupId, isParentInSync, getRFNodes, updateNode]
  )

  return {
    dragTargetGroupId,
    dragLeavingGroupId,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
  }
}
