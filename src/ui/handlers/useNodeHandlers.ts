import { useReactFlow } from '@xyflow/react'
import { useCallback, useRef, useEffect } from 'react'

import { cryptoRandomId } from '../../core/history'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseNodeHandlersOptions {
  doc: GraphDocument | null
  domainAddNode: (node: any) => void
  domainRemoveNode: (nodeId: string) => void
  domainRemoveNodes: (nodeIds: string[]) => void
  domainAddEdge: (sourceId: string, targetId: string) => void
  rfNodes: any[]
}

export interface UseNodeHandlersReturn {
  handleAddNode: (kind: string) => void
  handleDeleteSelection: () => void
  addNeighborWrapper: (...args: any[]) => void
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
  const addNeighborRef = useRef<any>(null)
  const addNeighborWrapper = useCallback((...args: any[]) => addNeighborRef.current?.(...args), [])
  const deleteNodeRef = useRef<any>(null)
  const deleteNodeWrapper = useCallback((nodeId: string) => deleteNodeRef.current?.(nodeId), [])

  // Assign refs when doc changes
  useEffect(() => {
    if (!doc) return

    addNeighborRef.current = (type: string, sourceId: string, side?: string) => {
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
    const selected = rfNodes.filter((n: any) => n.selected).map((n: any) => n.id)
    if (selected.length > 0) domainRemoveNodes(selected)
  }, [rfNodes, domainRemoveNodes])

  const selectionCount = rfNodes.filter((n: any) => n.selected).length

  return {
    handleAddNode,
    handleDeleteSelection,
    addNeighborWrapper,
    deleteNodeWrapper,
    selectionCount,
  }
}
