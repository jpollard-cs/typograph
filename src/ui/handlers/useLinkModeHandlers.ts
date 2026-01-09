import { useState, useCallback } from 'react'

export interface UseLinkModeHandlersOptions {
  addEdge: (sourceId: string, targetId: string) => void
}

export interface UseLinkModeHandlersReturn {
  linkMode: boolean
  linkModeFirstNode: string | null
  handleStartLinkMode: (nodeId: string) => void
  handleLinkModeTap: (nodeId: string) => void
  handleToggleLinkMode: () => void
  setLinkMode: (mode: boolean) => void
  setLinkModeFirstNode: (nodeId: string | null) => void
}

/**
 * Custom hook for link mode state and handlers
 * Manages the UI state for connecting nodes via click/tap
 */
export function useLinkModeHandlers({
  addEdge,
}: UseLinkModeHandlersOptions): UseLinkModeHandlersReturn {
  const [linkMode, setLinkMode] = useState(false)
  const [linkModeFirstNode, setLinkModeFirstNode] = useState<string | null>(null)

  const handleStartLinkMode = useCallback((nodeId: string) => {
    setLinkMode(true)
    setLinkModeFirstNode(nodeId)
  }, [])

  const handleLinkModeTap = useCallback(
    (nodeId: string) => {
      if (linkMode && linkModeFirstNode && nodeId !== linkModeFirstNode) {
        addEdge(linkModeFirstNode, nodeId)
        setLinkMode(false)
        setLinkModeFirstNode(null)
      }
    },
    [linkMode, linkModeFirstNode, addEdge]
  )

  const handleToggleLinkMode = useCallback(() => {
    setLinkMode((prev) => !prev)
    if (linkMode) {
      setLinkModeFirstNode(null)
    }
  }, [linkMode])

  return {
    linkMode,
    linkModeFirstNode,
    handleStartLinkMode,
    handleLinkModeTap,
    handleToggleLinkMode,
    setLinkMode,
    setLinkModeFirstNode,
  }
}
