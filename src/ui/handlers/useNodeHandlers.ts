import { useReactFlow, Node } from '@xyflow/react'
import { useCallback, useRef, useEffect } from 'react'

import { cryptoRandomId } from '../../core/history'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

type AddNeighborFunction = (type: string, sourceId: string, _side?: string) => void

export interface UseNodeHandlersOptions {
  doc: GraphDocument | null
  domainAddNode: (node: {
    id?: string
    position: { x: number; y: number }
    data?: Record<string, unknown>
    type?: string
    label?: string
  }) => boolean
  domainRemoveNode: (nodeId: string) => void
  domainRemoveNodes: (nodeIds: string[]) => void
  domainAddEdge: (sourceId: string, targetId: string) => void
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
  domainAddNode,
  domainRemoveNode,
  domainRemoveNodes,
  domainAddEdge,
  rfNodes,
}: UseNodeHandlersOptions): UseNodeHandlersReturn {
  const { screenToFlowPosition } = useReactFlow()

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
