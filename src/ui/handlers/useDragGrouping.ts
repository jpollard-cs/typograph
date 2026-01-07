import { Node, XYPosition, useReactFlow } from '@xyflow/react'
import React, { useState, useCallback } from 'react'

import { wouldCreateContainmentCycle } from '../../core/dagUtils'
import { TGraphNode } from '../../core/graphSchema'
import { calculateOverlapPercentage, shouldDetach } from '../utils/groupContainmentUtils'

import type { Node as DomainNode } from '../../modules/diagram/domain/models/Node'
import type { AppNode } from '../../types/reactflow'

const HEADER_HEIGHT = 40

export interface UseDragGroupingOptions {
  domainUpdateNode: (id: string, patch: Partial<TGraphNode>) => void
  getRFNodes: () => Node[]
  resizeGroup?: (groupId: string) => void // Callback to trigger resize after reparenting
}

export interface UseDragGroupingReturn {
  dragTargetGroupId: string | null
  dragLeavingGroupId: string | null
  onNodeDragStart: (_e: React.MouseEvent, _node: AppNode, _nodes: AppNode[]) => void
  onNodeDrag: (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => boolean | void
  onNodeDragStop: (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => boolean | void
}

export function useDragGrouping({
  domainUpdateNode,
  getRFNodes,
}: UseDragGroupingOptions): UseDragGroupingReturn {
  const [dragTargetGroupId, setDragTargetGroupId] = useState<string | null>(null)
  const [dragLeavingGroupId, setDragLeavingGroupId] = useState<string | null>(null)

  // Ref for expansion fatigue
  const expansionState = React.useRef<{ startTime: number | null }>({ startTime: null })

  // Ref for parent bounds at drag start (for stable detachment calculation)
  const dragStartParentBounds = React.useRef<{
    id: string
    x: number
    y: number
    width: number
    height: number
  } | null>(null)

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

      // Reset expansion state
      expansionState.current.startTime = null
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
      let isInExpansionZone = false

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

          // CURSOR CHECK: Is the mouse cursor inside the parent group?
          // If cursor is outside (or near the edge), we assume intent to DETACH, so we disable auto-resize.
          // This allows the node to "break free" instead of the group expanding endlessly.
          // We apply a BUFFER (roughly equal to the expansion padding) to ensure we stop expanding

          const EXPANSION_BUFFER = 60

          if (event) {
            const cursorFlowPos = screenToFlowPosition({ x: event.clientX, y: event.clientY })

            // Safe Zone (Inner): Always allow resize
            const isSafe =
              cursorFlowPos.x >= parentX + 20 &&
              cursorFlowPos.x <= parentX + parentWidth - EXPANSION_BUFFER &&
              cursorFlowPos.y >= parentY + 20 &&
              cursorFlowPos.y <= parentY + parentHeight - EXPANSION_BUFFER

            if (isSafe) {
              expansionState.current.startTime = null // Reset timer
            } else {
              // Expansion Zone: Inner Buffer OR Outer Tolerance
              // We allow expansion if we are pushing the edge, even if slightly outside (lag adjustment)
              isInExpansionZone =
                cursorFlowPos.x >= parentX - 100 && // Left tolerance 100px
                cursorFlowPos.x <= parentX + parentWidth + 100 && // Right tolerance 100px
                cursorFlowPos.y >= parentY - 100 && // Top tolerance 100px
                cursorFlowPos.y <= parentY + parentHeight + 100 // Bottom tolerance 100px

              if (isInExpansionZone) {
                // Buffer Zone Logic: Allow expansion for a limited time (Fatigue)
                if (!expansionState.current.startTime) {
                  expansionState.current.startTime = Date.now()
                }

                // If pushing for > 800ms, STOP expanding to allow detachment
                if (Date.now() - expansionState.current.startTime > 800) {
                  allowResize = false
                }
              } else {
                // Strictly outside tolerance -> Detach immediately
                allowResize = false
                expansionState.current.startTime = null
              }
            }
          }

          // Calculate child relative bounds (relative to SNAPSHOT parent origin for stable detachment)
          // Use snapshot bounds so detachment calculation isn't affected by parent expansion
          const snapshotBounds = dragStartParentBounds.current

          // IMPORTANT: Only perform detachment calculation if we have a valid snapshot for THIS parent
          // If snapshot doesn't match (e.g., node was just reparented), skip detachment logic
          // Otherwise newly reparented nodes immediately appear to be "leaving"
          const hasValidSnapshot = snapshotBounds?.id === parent.id

          if (hasValidSnapshot) {
            const childRelativeBounds = {
              x: nodeRect.x - snapshotBounds.x,
              y: nodeRect.y - snapshotBounds.y,
              width: nodeRect.width,
              height: nodeRect.height,
            }

            // Define group content area (using SNAPSHOT dimensions for stable detachment)
            const groupContentBounds = {
              x: 0,
              y: HEADER_HEIGHT,
              width: snapshotBounds.width,
              height: Math.max(0, snapshotBounds.height - HEADER_HEIGHT),
            }

            // Calculate overlap against snapshot bounds
            const overlapPercent = calculateOverlapPercentage(
              childRelativeBounds,
              groupContentBounds
            )

            // Debug log (optional, remove in production)
            // console.log(`Overlap for ${node.id} in ${parent.id}: ${(overlapPercent * 100).toFixed(1)}%`)

            // If less than 50% overlap with ORIGINAL parent bounds:
            // 1. Mark as leaving
            // 2. STOP EXPANSION - parent should not grow further, allowing child to exit
            if (shouldDetach(overlapPercent)) {
              leavingId = parent.id
              allowResize = false // Critical: stop expansion so child can break free
            }
          }
          // If no valid snapshot, allow resize (parent will expand to contain the new child)
        }
      }

      setDragTargetGroupId(bestTarget)
      setDragLeavingGroupId(leavingId)

      return allowResize
    },
    [getRFNodes, getIntersectingNodes, screenToFlowPosition]
  )

  const onNodeDragStop = useCallback(
    (e: React.MouseEvent, node: AppNode, _nodes: AppNode[]) => {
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
        if (targetGroupId === node.parentId) return false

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

        if (wouldCreateContainmentCycle(node.id, targetGroupId, domainNodes)) {
          return true
        }

        const group = allNodesMap.get(targetGroupId)
        if (!group) return false

        const absPos = getAbsolutePosition(node)
        const groupAbsPos = getAbsolutePosition(group)

        const relX = absPos.x - groupAbsPos.x
        const relY = absPos.y - groupAbsPos.y

        domainUpdateNode(node.id, {
          parentId: targetGroupId,
          position: { x: relX, y: relY },
          data: { nestingDepth: ((group.data?.nestingDepth as number) || 0) + 1 },
        })

        // Note: resizeGroup is triggered automatically by useEffect in useGroupAutoResize
        // watching for parentId changes - no need to call it explicitly here

        return true
      }

      // DETACHING FROM PARENT
      else if (node.parentId && leavingGroupId) {
        if (!isParentInSync(node, node.parentId)) {
          return false
        }

        const parent = allNodesMap.get(node.parentId)
        const nodeData = node.data as { width?: number; height?: number } | undefined
        const width = node.measured?.width ?? nodeData?.width ?? node.width ?? 200
        const height = node.measured?.height ?? nodeData?.height ?? node.height ?? 150
        const { x, y } = getAbsolutePosition(node)
        // const nodeRect = ... (removed unused)

        let shouldLeave = false
        if (parent) {
          // Verify with consistent overlap logic
          const parentWidth = parent.measured?.width ?? parent.width ?? 200
          const parentHeight = parent.measured?.height ?? parent.height ?? 150
          const parentPos = getAbsolutePosition(parent)

          const childRelativeBounds = {
            x: x - parentPos.x,
            y: y - parentPos.y,
            width,
            height,
          }

          const groupContentBounds = {
            x: 0,
            y: HEADER_HEIGHT,
            width: parentWidth,
            height: Math.max(0, parentHeight - HEADER_HEIGHT),
          }

          const overlapPercent = calculateOverlapPercentage(childRelativeBounds, groupContentBounds)
          shouldLeave = shouldDetach(overlapPercent)
        }

        if (shouldLeave) {
          domainUpdateNode(node.id, {
            parentId: undefined,
            position: { x, y },
            data: { nestingDepth: 0 },
          })
          return true
        }
      }

      return false
    },
    [dragTargetGroupId, dragLeavingGroupId, getRFNodes, domainUpdateNode, isParentInSync]
  )

  return {
    dragTargetGroupId,
    dragLeavingGroupId,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragStop,
  }
}
