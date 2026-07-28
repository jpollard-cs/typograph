import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'

export interface VisualizationShareFocus {
  readonly nodeId: string
  readonly block: string
  /** Optional display label for the ShareUrlModal viz banner. */
  readonly label?: string
}

export interface VisualizationShareContextValue {
  readonly selectedNodeId: string | null
  /**
   * Open ShareUrlModal in visualization-share mode with this focus.
   * Always opens the modal (never one-click copies).
   */
  readonly openVisualizationShareModal: (focus: VisualizationShareFocus) => void
  /** Soft-fail when node/block cannot be resolved for authoring. */
  readonly reportShareUnavailable: (message: string) => void
  readonly lastShareFeedback: string | null
}

const VisualizationShareContext = createContext<VisualizationShareContextValue | null>(null)

export interface VisualizationShareProviderProps {
  readonly children: React.ReactNode
  readonly selectedNodeId: string | null
  readonly openVisualizationShareModal: (focus: VisualizationShareFocus) => void
}

export function VisualizationShareProvider({
  children,
  selectedNodeId,
  openVisualizationShareModal,
}: VisualizationShareProviderProps) {
  const [lastShareFeedback, setLastShareFeedback] = useState<string | null>(null)
  const feedbackTimerRef = useRef<number | null>(null)

  const reportShareUnavailable = useCallback((message: string) => {
    setLastShareFeedback(message)
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current)
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      feedbackTimerRef.current = null
      setLastShareFeedback(null)
    }, 2200)
  }, [])

  const value = useMemo<VisualizationShareContextValue>(
    () => ({
      selectedNodeId,
      openVisualizationShareModal,
      reportShareUnavailable,
      lastShareFeedback,
    }),
    [lastShareFeedback, openVisualizationShareModal, reportShareUnavailable, selectedNodeId]
  )

  return (
    <VisualizationShareContext.Provider value={value}>
      {children}
    </VisualizationShareContext.Provider>
  )
}

export function useVisualizationShare(): VisualizationShareContextValue | null {
  return useContext(VisualizationShareContext)
}
