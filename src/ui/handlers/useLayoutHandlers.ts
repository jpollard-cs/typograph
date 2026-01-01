import { useReactFlow } from '@xyflow/react'
import { useCallback } from 'react'

import { elkLayout } from '../../core/elkLayout'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseLayoutHandlersOptions {
  doc: GraphDocument | null
  domainApplyLayout: (updates: any[]) => void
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
  domainApplyLayout,
}: UseLayoutHandlersOptions): UseLayoutHandlersReturn {
  const { fitView } = useReactFlow()

  const handleLayout = useCallback(async () => {
    if (!doc) return
    const layoutOptions = doc.configuration?.layout || {
      algorithm: 'layered',
      direction: 'DOWN',
      edgeRouting: 'ORTHOGONAL',
    }

    const nodes = doc.nodes.map((n) => ({ ...n.toDTO(), width: 180, height: 100 }))
    const edges = doc.edges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
    }))

    try {
      const positions = await elkLayout({ nodes, edges }, layoutOptions as any)

      const updates = Object.entries(positions).map(([id, pos]) => ({
        nodeId: id,
        x: pos.x,
        y: pos.y,
      }))

      domainApplyLayout(updates)
      setTimeout(() => fitView({ padding: 0.2, duration: 800 }), 100)
    } catch (err) {
      console.error('Layout failed:', err)
    }
  }, [doc, domainApplyLayout, fitView])

  const handleFitView = useCallback(() => {
    fitView({ padding: 0.2 })
  }, [fitView])

  return {
    handleLayout,
    handleFitView,
  }
}
