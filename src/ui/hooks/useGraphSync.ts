import { useEffect, useMemo, useCallback, Dispatch, SetStateAction, useRef } from 'react'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import type { AppNode, AppEdge } from '../../types/reactflow'
import type { NodeChange, EdgeChange } from '@xyflow/react'

interface UseGraphSyncProps {
  doc: GraphDocument | null
  nodes: AppNode[]
  setNodes: Dispatch<SetStateAction<AppNode[]>>
  onNodesChangeRF: (changes: NodeChange<AppNode>[]) => void
  edges: AppEdge[]
  setEdges: Dispatch<SetStateAction<AppEdge[]>>
  onEdgesChangeRF: (changes: EdgeChange<AppEdge>[]) => void
  handlers: {
    addNeighborWrapper: (kind: string, fromId: string, side?: string) => void
    deleteNodeWrapper: (nodeId: string) => void
    handleStartLinkMode: (id: string) => void
    handleLinkModeTap: (id: string) => void
    handleNodeTypeClick: (type: string) => void
  }
  uiState: {
    linkMode: boolean
    linkModeFirstNode: string | null
    showNodeTypes: boolean
    setShowNodeTypes: Dispatch<SetStateAction<boolean>>
    setDetailsNodeId: Dispatch<SetStateAction<string | null>>
  }
}

export function useGraphSync({
  doc,
  nodes,
  setNodes,
  onNodesChangeRF,
  edges,
  setEdges,
  onEdgesChangeRF,
  handlers,
  uiState,
}: UseGraphSyncProps) {
  const isSyncingRef = useRef(false)
  const nodesRef = useRef(nodes)
  const edgesRef = useRef(edges)

  // Update refs on every render
  nodesRef.current = nodes
  edgesRef.current = edges

  const { linkMode, linkModeFirstNode, showNodeTypes, setShowNodeTypes, setDetailsNodeId } = uiState

  const { nextNodes, nextEdges } = useMemo(() => {
    if (!doc) return { nextNodes: [], nextEdges: [] }

    // 1. Map all nodes to RF format
    const nodesArray: AppNode[] = doc.nodes.map((node) => {
      const isGroup = node.type === 'group'
      const dto = node.toDTO()
      const isSelected = nodesRef.current.find((rn) => rn.id === node.id.toString())?.selected

      return {
        ...dto,
        type: isGroup ? 'group' : 'box',
        selected: isSelected,
        draggable: true,
        parentId: node.parentId ? node.parentId.toString() : undefined,
        extent: node.parentId ? 'parent' : undefined,
        data: {
          ...dto.data,
          addNeighbor: handlers.addNeighborWrapper,
          onDeleteNode: handlers.deleteNodeWrapper,
          onOpenDetails: setDetailsNodeId,
          onStartLinkMode: handlers.handleStartLinkMode,
          onLinkModeTap: handlers.handleLinkModeTap,
          linkMode: linkMode,
          isLinkModeFirstNode: linkModeFirstNode === node.id.toString(),
          isGroup: isGroup,
          groupChildren: isGroup
            ? doc.nodes
                .filter((n) => n.parentId?.toString() === node.id.toString())
                .map((n) => n.id.toString())
            : undefined,
          onNodeTypeClick: handlers.handleNodeTypeClick,
          showNodeTypes: showNodeTypes,
          onToggleNodeTypes: () => setShowNodeTypes((prev) => !prev),
          availableTypes: doc.configuration?.nodeTypes || [],
        },
      } as AppNode
    })

    // 2. Map all edges to RF format (with DTO mapping logic)
    const edgesArray: AppEdge[] = doc.edges.map((edge) => {
      const dto = {
        id: edge.id.toString(),
        source: edge.source,
        target: edge.target,
        label: edge.label,
        style: edge.style,
        data: edge.data,
      }
      const isSelected = edgesRef.current.find((re) => re.id === edge.id.toString())?.selected

      return {
        ...dto,
        type: 'smart',
        selected: isSelected,
        data: { ...dto.data },
        markerEnd: {
          type: 'arrowclosed',
          width: 20,
          height: 20,
          color: dto.style?.color || '#b1b1b7',
        },
        style: {
          strokeWidth: 2,
          stroke: dto.style?.color || '#b1b1b7',
        },
        animated: dto.style?.animated,
        label: dto.label,
      } as AppEdge
    })

    // 3. Sort nodes so parents appear before children (required by React Flow)
    const nodesById = new Map(nodesArray.map((node) => [node.id, node]))
    const visited = new Set<string>()
    const stack = new Set<string>()
    const sortedNodes: AppNode[] = []

    const visit = (nodeId: string) => {
      if (stack.has(nodeId)) {
        console.warn(`useGraphSync: Circular parent relationship detected at node ${nodeId}`)
        return
      }
      if (visited.has(nodeId)) return

      const node = nodesById.get(nodeId)
      if (!node) return

      stack.add(nodeId)
      if (node.parentId) {
        visit(node.parentId)
      }
      stack.delete(nodeId)

      visited.add(nodeId)
      sortedNodes.push(node)
    }

    nodesArray.forEach((node) => visit(node.id))

    // Final safety check: filter out nodes whose parent is missing from the final array
    const finalIds = new Set(sortedNodes.map((n) => n.id))
    const safeNodes = sortedNodes.filter((n) => {
      if (n.parentId && !finalIds.has(n.parentId)) {
        console.warn(`useGraphSync: Filtering node ${n.id} because parent ${n.parentId} is missing`)
        return false
      }
      return true
    })

    return { nextNodes: safeNodes, nextEdges: edgesArray }
  }, [
    doc,
    handlers.addNeighborWrapper,
    handlers.deleteNodeWrapper,
    handlers.handleStartLinkMode,
    handlers.handleLinkModeTap,
    handlers.handleNodeTypeClick,
    linkMode,
    linkModeFirstNode,
    showNodeTypes,
    setShowNodeTypes,
    setDetailsNodeId,
  ])

  useEffect(() => {
    if (isSyncingRef.current) {
      return
    }

    isSyncingRef.current = true

    // Use functional updates to preserve selection state from current RF nodes
    // while updating structure/data from the Domain
    setNodes((prevNodes) => {
      const selectionMap = new Map(prevNodes.map((n) => [n.id, n.selected]))
      return nextNodes.map((n) => ({
        ...n,
        selected: selectionMap.get(n.id) ?? n.selected,
      }))
    })

    setEdges((prevEdges) => {
      const selectionMap = new Map(prevEdges.map((e) => [e.id, e.selected]))
      return nextEdges.map((e) => ({
        ...e,
        selected: selectionMap.get(e.id) ?? e.selected,
      }))
    })

    // Reset syncing flag after a tick to allow updates
    setTimeout(() => {
      isSyncingRef.current = false
    }, 0)
  }, [nextNodes, nextEdges, doc, setNodes, setEdges])

  const onNodesChange = useCallback(
    (changes: NodeChange<AppNode>[]) => {
      onNodesChangeRF(changes)
      isSyncingRef.current = true
      setTimeout(() => (isSyncingRef.current = false), 0)
    },
    [onNodesChangeRF]
  )

  const onEdgesChange = useCallback(
    (changes: EdgeChange<AppEdge>[]) => {
      onEdgesChangeRF(changes)
    },
    [onEdgesChangeRF]
  )

  return {
    onNodesChange,
    onEdgesChange,
  }
}
