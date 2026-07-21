import { useReactFlow } from '@xyflow/react'
import { useCallback } from 'react'

import { elkLayout } from '../../core/elkLayout'

import type { TEdgeRouting, TEdgeType } from '../../core/graphSchema'
import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

type LayoutEdgeUpdate = {
  sourceHandle: string
  targetHandle: string
  pathType: TEdgeType
}

function pathTypeForRouting(edgeRouting: TEdgeRouting): TEdgeType {
  switch (edgeRouting) {
    case 'POLYLINE':
      return 'straight'
    case 'SPLINES':
      return 'bezier'
    case 'ORTHOGONAL':
      return 'smoothstep'
  }
}

export interface UseLayoutHandlersOptions {
  doc: GraphDocument | null
  applyLayout: (
    updates: { nodeId: string; x: number; y: number }[],
    edgeUpdates: Record<string, LayoutEdgeUpdate>
  ) => void
  visibleNodeIds?: Set<string>
  setNodeData: (id: string, data: Record<string, unknown>) => void
}

export interface UseLayoutHandlersReturn {
  handleLayout: () => Promise<void>
  handleFitView: () => void
}

/**
 * Custom hook for layout and view management
 */
export function useLayoutHandlers({
  doc,
  applyLayout,
  setNodeData,
  visibleNodeIds,
}: UseLayoutHandlersOptions): UseLayoutHandlersReturn {
  const { fitView } = useReactFlow()

  const handleLayout = useCallback(async () => {
    if (!doc) return
    const layoutOptions = doc.configuration?.layout || {
      algorithm: 'layered',
      direction: 'DOWN',
      edgeRouting: 'ORTHOGONAL',
    }

    const nodes = doc.nodes
      .filter((n) => !visibleNodeIds || visibleNodeIds.has(String(n.id)))
      .map((n) => {
        const dto = n.toDTO()
        // Use DTO width/height if available (group nodes), else standard defaults
        return {
          ...dto,
          width: dto.width || 180,
          height: dto.height || 100,
        }
      })

    const edges = doc.edges
      .filter(
        (e) =>
          (!visibleNodeIds || visibleNodeIds.has(e.source)) &&
          (!visibleNodeIds || visibleNodeIds.has(e.target))
      )
      .map((e) => ({
        id: e.id.toString(),
        source: e.source,
        target: e.target,
      }))

    try {
      const { positions, edgeHandles } = await elkLayout({ nodes, edges }, layoutOptions)

      const updates = Object.entries(positions).map(([id, pos]) => ({
        nodeId: id,
        x: pos.x,
        y: pos.y,
      }))

      const pathType = pathTypeForRouting(layoutOptions.edgeRouting ?? 'ORTHOGONAL')
      const edgeUpdates = Object.fromEntries(
        Object.entries(edgeHandles).map(([edgeId, handles]) => [edgeId, { ...handles, pathType }])
      )

      applyLayout(updates, edgeUpdates)

      // Apply width/height updates for groups
      // ELK calculates the bounding box for groups, so we must update the domain model
      // to match the layout's expectation, otherwise visual desync occurs.
      Object.entries(positions).forEach(([id, pos]) => {
        if (pos.width && pos.height) {
          // Check if it's a group node in the doc
          const node = doc.nodes.find((n) => n.id.toString() === id)
          if (node && node.type === 'group') {
            setNodeData(id, { width: pos.width, height: pos.height })
          }
        }
      })

      setTimeout(() => {
        void fitView({ padding: 0.2, duration: 800 })
      }, 100)
    } catch (err) {
      console.error('Layout failed:', err)
    }
  }, [doc, applyLayout, setNodeData, fitView, visibleNodeIds])

  const handleFitView = useCallback(() => {
    void fitView({ padding: 0.2 })
  }, [fitView])

  return {
    handleLayout,
    handleFitView,
  }
}
