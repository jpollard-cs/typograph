import { useReactFlow } from '@xyflow/react'
import { useCallback, useRef, useEffect } from 'react'

import { TGraphNode } from '../../core/graphSchema'
import { cryptoRandomId } from '../../core/history'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import type { AppNode } from '../../types/reactflow'

export interface UseNodeHandlersOptions {
  doc: GraphDocument | null
  domainAddNode: (node: TGraphNode) => void
  domainRemoveNode: (nodeId: string) => void
  domainRemoveNodes: (nodeIds: string[]) => void
  domainAddEdge: (sourceId: string, targetId: string) => void
  rfNodes: AppNode[]
}

export interface UseNodeHandlersReturn {
  handleAddNode: (kind: string) => void
  handleDeleteSelection: () => void
  addNeighborWrapper: (kind: string, fromId: string, side?: string) => void
  deleteNodeWrapper: (nodeId: string) => void
  selectionCount: number
}

/**
 * Custom hook for node manipulation handlers
 * Handles adding, removing, and connecting nodes
 */
export function useNodeHandlers({
  doc,
  domainAddNode,
  domainRemoveNode,
  domainRemoveNodes,
  domainAddEdge,
  rfNodes,
}: UseNodeHandlersOptions): UseNodeHandlersReturn {
  const { screenToFlowPosition } = useReactFlow()

  // Wrapper refs to avoid recursive deps
  const addNeighborRef = useRef<((kind: string, fromId: string, side?: string) => void) | null>(
    null
  )
  const addNeighborWrapper = useCallback(
    (kind: string, fromId: string, side?: string) => addNeighborRef.current?.(kind, fromId, side),
    []
  )
  const deleteNodeRef = useRef<((nodeId: string) => void) | null>(null)
  const deleteNodeWrapper = useCallback((nodeId: string) => deleteNodeRef.current?.(nodeId), [])

  // Assign refs when doc changes
  useEffect(() => {
    if (!doc) return

    addNeighborRef.current = (type: string, sourceId: string, _side?: string) => {
      const source = doc.nodes.find((n) => n.id.toString() === sourceId)
      if (!source) return

      const OFFSET = 250
      const newPos = { x: source.position.x + OFFSET, y: source.position.y }
      const newId = cryptoRandomId()

      domainAddNode({
        id: newId,
        type,
        label: type,
        position: newPos,
        data: {},
      })

      domainAddEdge(sourceId, newId)
    }

    deleteNodeRef.current = (nodeId: string) => {
      domainRemoveNode(nodeId)
    }
  }, [doc, domainAddNode, domainRemoveNode, domainAddEdge])

  const handleAddNode = useCallback(
    (kind: string) => {
      const center = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      domainAddNode({
        id: cryptoRandomId(),
        type: kind,
        label: kind,
        position: center,
        data: {},
      })
    },
    [screenToFlowPosition, domainAddNode]
  )

  const handleDeleteSelection = useCallback(() => {
    const selected = rfNodes.filter((n) => n.selected).map((n) => n.id)
    if (selected.length > 0) domainRemoveNodes(selected)
  }, [rfNodes, domainRemoveNodes])

  const selectionCount = rfNodes.filter((n) => n.selected).length

  return {
    handleAddNode,
    handleDeleteSelection,
    addNeighborWrapper,
    deleteNodeWrapper,
    selectionCount,
  }
}
