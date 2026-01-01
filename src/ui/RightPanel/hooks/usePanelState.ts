import { useMemo } from 'react'

export interface UsePanelStateOptions {
  nodes: unknown[]
  edges: unknown[]
}

export interface UsePanelStateReturn {
  selectedNode: unknown
  selectedEdge: unknown
  selectionType: 'node' | 'edge' | 'none'
  hasSelection: boolean
}

/**
 * Hook to manage panel selection state
 * Determines what to show based on current selection
 */
export function usePanelState({ nodes, edges }: UsePanelStateOptions): UsePanelStateReturn {
  const selectedNode = useMemo(() => {
    return nodes.find((n) => (n as { selected?: boolean }).selected) ?? null
  }, [nodes])

  const selectedEdge = useMemo(() => {
    return edges.find((e) => (e as { selected?: boolean }).selected) ?? null
  }, [edges])

  const selectionType = useMemo(() => {
    if (selectedNode) return 'node'
    if (selectedEdge) return 'edge'
    return 'none'
  }, [selectedNode, selectedEdge])

  const hasSelection = selectionType !== 'none'

  return {
    selectedNode,
    selectedEdge,
    selectionType,
    hasSelection,
  }
}
