import { useReactFlow, Node } from '@xyflow/react'
import { useCallback, useRef, useEffect } from 'react'

import { cryptoRandomId } from '../../core/history'
import { findConnectedNodePosition, findOpenPositionNearPoint } from '../utils/nodePlacement'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import type { PlacementDirection, PlacementRect } from '../utils/nodePlacement'

type AddNeighborFunction = (type: string, sourceId: string, _side?: string) => void

export interface UseNodeHandlersOptions {
  doc: GraphDocument | null
  addNode: (node: {
    id?: string
    position: { x: number; y: number }
    data?: Record<string, unknown>
    type?: string
    label?: string
  }) => boolean
  removeNode: (nodeId: string) => void
  removeNodes: (nodeIds: string[]) => void
  updateNode: (
    id: string,
    patch: {
      type?: string
      label?: string
      data?: unknown
      position?: { x: number; y: number }
      parentId?: string | null
    }
  ) => void
  addEdge: (sourceId: string, targetId: string) => void
  rfNodes: Node[]
}

export interface UseNodeHandlersReturn {
  handleAddNode: (kind: string) => void
  handleDeleteSelection: () => void
  addNeighborWrapper: AddNeighborFunction
  deleteNodeWrapper: (nodeId: string) => void
  selectionCount: number
}

/**
 * Custom hook for node manipulation handlers
 * Handles adding, removing, and connecting nodes
 */
export function useNodeHandlers({
  doc,
  addNode,
  removeNode,
  removeNodes,
  updateNode,
  addEdge,
  rfNodes,
}: UseNodeHandlersOptions): UseNodeHandlersReturn {
  const { screenToFlowPosition, getIntersectingNodes } = useReactFlow()

  // Wrapper refs to avoid recursive deps
  const addNeighborRef = useRef<AddNeighborFunction | null>(null)
  const addNeighborWrapper: AddNeighborFunction = useCallback(
    (type, sourceId, side) => addNeighborRef.current?.(type, sourceId, side),
    []
  )
  const deleteNodeRef = useRef<((id: string) => void) | null>(null)
  const deleteNodeWrapper = useCallback((nodeId: string) => deleteNodeRef.current?.(nodeId), [])

  // Assign refs when doc changes
  useEffect(() => {
    if (!doc) return

    addNeighborRef.current = (type: string, sourceId: string, side?: string) => {
      const source = doc.nodes.find((n) => n.id.toString() === sourceId)
      if (!source) return

      const directionMap: Record<string, PlacementDirection> = {
        left: 'left',
        right: 'right',
        up: 'up',
        top: 'up',
        down: 'down',
        bottom: 'down',
      }
      const direction = directionMap[side || ''] || 'right'

      const rfNodesMap = new Map(rfNodes.map((node) => [node.id, node]))
      const getAbsolutePosition = (nodeId: string): { x: number; y: number } => {
        let x = 0
        let y = 0
        let currentId: string | undefined = nodeId

        while (currentId) {
          const node = rfNodesMap.get(currentId)
          if (!node) break
          x += node.position.x
          y += node.position.y
          currentId = node.parentId
        }
        return { x, y }
      }

      const sourceRfNode = rfNodesMap.get(sourceId)
      const sourceAbsolute = sourceRfNode ? getAbsolutePosition(sourceId) : source.position
      const sourceData = sourceRfNode?.data as { width?: number; height?: number } | undefined

      const sourceRect: PlacementRect = {
        x: sourceAbsolute.x,
        y: sourceAbsolute.y,
        width: sourceRfNode?.measured?.width ?? sourceRfNode?.width ?? sourceData?.width ?? 260,
        height: sourceRfNode?.measured?.height ?? sourceRfNode?.height ?? sourceData?.height ?? 120,
      }

      const newPos = findConnectedNodePosition({
        sourceRect,
        direction,
        isOccupied: (candidateRect) =>
          getIntersectingNodes(candidateRect, true).some((node) => node.id !== sourceId),
      })
      const newId = cryptoRandomId()

      addNode({
        id: newId,
        type,
        label: type,
        position: newPos,
        data: {},
      })

      addEdge(sourceId, newId)
    }

    deleteNodeRef.current = (nodeId: string) => {
      removeNode(nodeId)
    }
  }, [doc, addNode, removeNode, addEdge, rfNodes, getIntersectingNodes])

  const handleAddNode = useCallback(
    (kind: string) => {
      const center = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      })
      const position = findOpenPositionNearPoint({
        anchor: center,
        isOccupied: (candidateRect) => getIntersectingNodes(candidateRect, true).length > 0,
      })

      addNode({
        id: cryptoRandomId(),
        type: kind,
        label: kind,
        position,
        data: {},
      })
    },
    [screenToFlowPosition, addNode, getIntersectingNodes]
  )

  const handleDeleteSelection = useCallback(() => {
    const selectedNodes = rfNodes.filter((n) => n.selected)
    const selectedIds = selectedNodes.map((n) => n.id)
    const selectedIdSet = new Set(selectedIds)

    if (selectedIds.length === 0) return

    // Helper: Map for fast node lookups by ID
    const rfNodesMap = new Map(rfNodes.map((n) => [n.id, n]))

    // Helper: Calculate absolute position of a node (recursive)
    const getAbsolutePosition = (nodeId: string): { x: number; y: number } => {
      let x = 0
      let y = 0
      let currentId: string | undefined = nodeId

      while (currentId) {
        const node = rfNodesMap.get(currentId)
        if (!node) break
        x += node.position.x
        y += node.position.y
        currentId = node.parentId
      }
      return { x, y }
    }

    /**
     * UNGROUP / RESCUE LOGIC
     *
     * We must "rescue" any node that satisfies TWO conditions:
     * 1. It is NOT being deleted (not in selectedIdSet).
     * 2. Its parent IS being deleted (parentId in selectedIdSet).
     *
     * We reparent such nodes to the NEAREST ancestor that is NOT being deleted.
     */
    const nodesToRescue = rfNodes.filter(
      (n) => !selectedIdSet.has(n.id) && n.parentId && selectedIdSet.has(n.parentId)
    )

    nodesToRescue.forEach((node) => {
      const absPos = getAbsolutePosition(node.id)

      // Find the nearest ancestor that is NOT being deleted
      let targetParentId: string | undefined = undefined
      let currentParentId = node.parentId

      while (currentParentId && selectedIdSet.has(currentParentId)) {
        const gp = rfNodesMap.get(currentParentId)
        currentParentId = gp?.parentId
      }

      // If we found a stable ancestor, that's our new parentId
      // If we hit the root without finding a stable ancestor, parentId remains undefined (Root)
      targetParentId = currentParentId

      let newPos
      if (!targetParentId) {
        // Moving node to Root (World Space)
        newPos = absPos
      } else {
        // Moving node to Grandparent+ (Relative Space)
        const gpAbs = getAbsolutePosition(targetParentId)
        newPos = { x: absPos.x - gpAbs.x, y: absPos.y - gpAbs.y }
      }

      // Update the node in the domain
      // We do this before removeNodes to ensure the parentId change is recorded
      // before the parent object is destroyed in the repository.
      updateNode(node.id, {
        parentId: targetParentId || null,
        position: newPos,
      })
    })

    // Finally, delete the selected nodes (and their implied edges)
    removeNodes(selectedIds)
  }, [rfNodes, removeNodes, updateNode])

  const selectionCount = rfNodes.filter((n) => n.selected).length

  return {
    handleAddNode,
    handleDeleteSelection,
    addNeighborWrapper,
    deleteNodeWrapper,
    selectionCount,
  }
}
