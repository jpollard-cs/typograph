import { Node, useReactFlow } from '@xyflow/react'
import React, { useState, useCallback } from 'react'

import { wouldCreateContainmentCycle } from '../../core/dagUtils'
import { NodeUpdatePatch } from '../hooks/useGroupAutoResize'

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
  // Map of ParentID -> Initial Bounds (for stable detachment checks)
  const dragStartParentBounds = React.useRef<
    Map<
      string,
      {
        id: string
        x: number
        y: number
        width: number
        height: number
      }
    >
  >(new Map())

  // Use React Flow's native helpers
  const { getIntersectingNodes } = useReactFlow()

  /**
   * ============================================================================
   * MOTION INTENT DETECTION
   * ============================================================================
   */
  const motionHistory = React.useRef<Array<{ x: number; y: number; time: number }>>([])

  // Helper: Get absolute position (recursive)
  const getAbsolutePosition = useCallback((node: Node, nodeMap: Map<string, Node>) => {
    let x = node.position.x
    let y = node.position.y
    let current: Node | undefined = node

    while (current?.parentId) {
      const parent = nodeMap.get(current.parentId)
      if (!parent) break
      x += parent.position.x
      y += parent.position.y
      current = parent
    }
    return { x, y }
  }, [])

  const onNodeDragStart = useCallback(
    (_: React.MouseEvent, _primaryNode: Node, nodes: Node[]) => {
      // Clear previous bounds
      dragStartParentBounds.current.clear()
      const allNodes = getRFNodes()
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))

      // Snapshot bounds for ALL involved parents
      // We process all dragged nodes to find their parents
      const uniqueParents = new Set<string>()

      nodes.forEach((node) => {
        if (node.parentId) uniqueParents.add(node.parentId)
      })

      uniqueParents.forEach((parentId) => {
        const parent = allNodesMap.get(parentId)
        if (parent) {
          let parentX = parent.position.x
          let parentY = parent.position.y
          let current = parent.parentId
          while (current) {
            const gp = allNodesMap.get(current)
            if (!gp) break
            parentX += gp.position.x
            parentY += gp.position.y
            current = gp.parentId
          }

          const parentData = parent.data as { width?: number; height?: number } | undefined
          dragStartParentBounds.current.set(parentId, {
            id: parent.id,
            x: parentX,
            y: parentY,
            width: parent.measured?.width ?? parentData?.width ?? parent.width ?? 200,
            height: parent.measured?.height ?? parentData?.height ?? parent.height ?? 150,
          })
        }
      })

      // Reset expansion state and motion history
      expansionState.current.startTime = null
      motionHistory.current = []
    },
    [getRFNodes]
  )

  const onNodeDrag = useCallback(
    (event: React.MouseEvent, _node: Node, nodes: Node[]) => {
      const allNodes = getRFNodes()
      // Source of truth for structure (parentId)
      const allNodesMap = new Map(allNodes.map((n) => [n.id, n]))

      // Map of all nodes + currently dragged nodes overlay (for position)
      const activeNodesMap = new Map(allNodesMap)
      nodes.forEach((n) => activeNodesMap.set(n.id, n))

      // Helper to get absolute rect
      const getAbsoluteRect = (n: Node) => {
        const absPos = getAbsolutePosition(n, activeNodesMap)
        const nodeData = n.data as { width?: number; height?: number } | undefined
        const width = n.measured?.width ?? nodeData?.width ?? n.width ?? 200
        const height = n.measured?.height ?? nodeData?.height ?? n.height ?? 150

        return { ...absPos, width, height }
      }

      // 0. Compute Collective Rect (The "Virtual Node")
      // Only include nodes that are already initialized (have measured dimensions)
      // Only include nodes that are already initialized (have dimensions)
      const initializedNodes = nodes.filter(
        (n) => (n.measured?.width || n.width) && (n.measured?.height || n.height)
      )
      if (initializedNodes.length === 0) return undefined

      const rects = initializedNodes.map(getAbsoluteRect)
      const minX = Math.min(...rects.map((r) => r.x))
      const minY = Math.min(...rects.map((r) => r.y))
      const maxX = Math.max(...rects.map((r) => r.x + r.width))
      const maxY = Math.max(...rects.map((r) => r.y + r.height))

      const virtualRect = {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      }

      // 1. Find Potential Target Groups based on the Virtual Rect
      // Exclude all nodes currently being dragged from being potential targets
      const draggedIds = new Set(nodes.map((n) => n.id))
      const intersections = getIntersectingNodes(virtualRect, true).filter(
        (n) => n.type === 'group' && !draggedIds.has(n.id)
      )

      // 2. Filter candidates (DAG Cycle Check)
      // CRITICAL: Look up from allNodesMap to ensure parentId exists for checks
      const primaryNode = allNodesMap.get(nodes[0].id)
      if (!primaryNode) return undefined

      const candidates = intersections.filter((n) => {
        if (
          wouldCreateContainmentCycle(primaryNode.id, n.id, allNodes as unknown as DomainNode[])
        ) {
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

      // Don't target ANY of the current parents of the dragged selection
      // This prevents the "Blue Outline" on the group we are already inside
      if (bestTarget && dragStartParentBounds.current.has(bestTarget)) {
        bestTarget = null
      }

      // 4. Check "Leaving Parent" status
      // We check if the collective selection is escaping ANY of its original parents
      // This handles cases where the leader is an orphan but a follower is escaping a group
      let leavingId: string | null = null
      let allowResize = true
      let isEscapingAny = false

      for (const [parentId, snapshot] of dragStartParentBounds.current.entries()) {
        // Compare against FULL group bounds (including header) to ensure consistent 50% overlap logic
        const snapshotRect = {
          x: snapshot.x,
          y: snapshot.y,
          width: snapshot.width,
          height: snapshot.height,
        }

        // Use VIRTUAL RECT for overlap checking
        const ix = Math.max(virtualRect.x, snapshotRect.x)
        const iy = Math.max(virtualRect.y, snapshotRect.y)
        const iw =
          Math.min(virtualRect.x + virtualRect.width, snapshotRect.x + snapshotRect.width) - ix
        const ih =
          Math.min(virtualRect.y + virtualRect.height, snapshotRect.y + snapshotRect.height) - iy

        let intersectionArea = 0
        if (iw > 0 && ih > 0) intersectionArea = iw * ih

        const virtualArea = virtualRect.width * virtualRect.height
        const overlapRatio = virtualArea > 0 ? intersectionArea / virtualArea : 0

        // Check strict overlap (same as detachment logic)
        if (overlapRatio < 0.5) {
          leavingId = parentId
          // CRITICAL: We MUST allow resize even when escaping to maintain the "Rubber Band" effect.
          // The user wants the group to visually follow the nodes until the drop occurs.
          // The "Red" feedback handles the "Detachment" signal.
          allowResize = true
          isEscapingAny = true
          // If we found a group we are escaping, we shouldn't trigger resize on others
          break
        } else {
          // We are staying in this group (or at least overlapping significantly)
          // Explicitly allow resize (elasticity)
          allowResize = true
          // If we are inside one group, we probably aren't inside others (unless nested)
          // We continue loop just in case, but priority usually goes to the "Escaping" one if any
        }
      }

      // Signal escape state (for leader) - Visual Feedback only
      if (primaryNode && isEscapingAny !== primaryNode.data?.isEscaping) {
        updateNode(primaryNode.id, {
          data: { ...primaryNode.data, isEscaping: isEscapingAny },
        })
      }

      setDragTargetGroupId(bestTarget)
      setDragLeavingGroupId(leavingId)

      return allowResize
    },
    [
      getRFNodes,
      getIntersectingNodes,
      setDragTargetGroupId,
      setDragLeavingGroupId,
      updateNode,
      getAbsolutePosition,
    ]
  )

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, _primaryNode: Node, nodes: Node[]) => {
      // ITERATE OVER ALL DRAGGED NODES
      // Each node decides its own fate (Reparent or Detach)
      let handledAny = false

      const allNodes = getRFNodes()
      const activeNodesMap = new Map(allNodes.map((n) => [n.id, n]))
      nodes.forEach((n) => activeNodesMap.set(n.id, n))

      nodes.forEach((node) => {
        // Logic is applied Per-Node
        const nodeAbsPos = getAbsolutePosition(node, activeNodesMap)
        const nodeRect = {
          ...nodeAbsPos,
          width: node.measured?.width ?? node.width ?? 200,
          height: node.measured?.height ?? node.height ?? 150,
        }

        // Find target for THIS node
        const intersections = getIntersectingNodes(nodeRect, true).filter(
          (n) => n.type === 'group' && n.id !== node.id && n.parentId !== node.id
        )

        // Cycle check
        const candidates = intersections.filter((n) => {
          return !wouldCreateContainmentCycle(node.id, n.id, allNodes as unknown as DomainNode[])
        })
        candidates.sort(
          (a, b) =>
            (a.measured?.width ?? 0) * (a.measured?.height ?? 0) -
            (b.measured?.width ?? 0) * (b.measured?.height ?? 0)
        )

        let targetId = candidates.length > 0 ? candidates[0].id : null
        if (targetId === node.parentId) targetId = null

        // REPARENTING
        if (targetId) {
          const group = activeNodesMap.get(targetId)
          if (group) {
            const groupAbs = getAbsolutePosition(group, activeNodesMap)
            const relX = nodeAbsPos.x - groupAbs.x
            const relY = nodeAbsPos.y - groupAbs.y

            updateNode(node.id, {
              parentId: targetId,
              position: { x: relX, y: relY },
              data: {
                ...(node.data || {}),
                nestingDepth: ((group.data?.nestingDepth as number) || 0) + 1,
              },
            })
            handledAny = true
          }
        }
        // DETACHING
        else if (node.parentId) {
          // Check detachment against snapshot
          const snapshot = dragStartParentBounds.current.get(node.parentId)

          let shouldLeave = false
          if (snapshot) {
            const snapshotRect = {
              x: snapshot.x,
              y: snapshot.y + HEADER_HEIGHT,
              width: snapshot.width,
              height: Math.max(0, snapshot.height - HEADER_HEIGHT),
            }
            const ix = Math.max(nodeRect.x, snapshotRect.x)
            const iy = Math.max(nodeRect.y, snapshotRect.y)
            const iw =
              Math.min(nodeRect.x + nodeRect.width, snapshotRect.x + snapshotRect.width) - ix
            const ih =
              Math.min(nodeRect.y + nodeRect.height, snapshotRect.y + snapshotRect.height) - iy
            let area = 0
            if (iw > 0 && ih > 0) area = iw * ih
            const nodeArea = nodeRect.width * nodeRect.height
            if (nodeArea > 0 && area / nodeArea < 0.5) shouldLeave = true
          } else {
            // Fallback live check
            const parent = activeNodesMap.get(node.parentId)
            if (parent) {
              const pAbs = getAbsolutePosition(parent, activeNodesMap)
              const pRect = {
                x: pAbs.x,
                y: pAbs.y + HEADER_HEIGHT,
                width: parent.measured?.width ?? 200,
                height: (parent.measured?.height ?? 150) - HEADER_HEIGHT,
              }
              const ix = Math.max(nodeRect.x, pRect.x)
              const iy = Math.max(nodeRect.y, pRect.y)
              const iw = Math.min(nodeRect.x + nodeRect.width, pRect.x + pRect.width) - ix
              const ih = Math.min(nodeRect.y + nodeRect.height, pRect.y + pRect.height) - iy
              if (iw > 0 && ih > 0) {
                const ratio = (iw * ih) / (nodeRect.width * nodeRect.height)
                if (ratio < 0.5) shouldLeave = true
              } else {
                shouldLeave = true // Completely out
              }
            }
          }

          if (shouldLeave) {
            updateNode(node.id, {
              parentId: null,
              position: nodeAbsPos, // Absolute
              data: { ...(node.data || {}), nestingDepth: 0 },
            })
            handledAny = true
          } else {
            // STAYING: Update position relative to current parent
            updateNode(node.id, { position: node.position })
            handledAny = true
          }
        } else {
          // ORPHAN MOVING: Update absolute position
          updateNode(node.id, { position: node.position })
          handledAny = true
        }

        if (node.data?.isEscaping) {
          updateNode(node.id, { data: { ...node.data, isEscaping: false } })
        }
      })

      // Reset
      setDragTargetGroupId(null)
      setDragLeavingGroupId(null)

      return handledAny
    },
    [getRFNodes, updateNode, getIntersectingNodes, getAbsolutePosition]
  )

  return {
    dragTargetGroupId,
    dragLeavingGroupId,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
  }
}
