import { useCallback } from 'react'

import type { TTheme, TMermaidTheme, TBackgroundPattern } from '../../core/graphSchema'
import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseThemeHandlersOptions {
  doc: GraphDocument | null
  updateTheme: (theme: TTheme) => void
  updateConfiguration: (config: Record<string, unknown>) => void
}

export interface UseThemeHandlersReturn {
  handleThemeChange: (theme: TTheme) => void
  handleBackgroundChange: (background: TBackgroundPattern) => void
  handleMermaidThemeChange: (mermaidTheme: TMermaidTheme) => void
}

/**
 * Custom hook for theme and appearance handlers
 */
export function useThemeHandlers({
  doc,
  updateTheme,
  updateConfiguration,
}: UseThemeHandlersOptions): UseThemeHandlersReturn {
  const handleThemeChange = useCallback(
    (theme: TTheme) => {
      if (!doc) return
      updateTheme(theme)
    },
    [doc, updateTheme]
  )

  const handleBackgroundChange = useCallback(
    (background: TBackgroundPattern) => {
      if (!doc) return
      updateConfiguration({
        appearance: {
          ...doc.configuration?.appearance,
          background,
        },
      })
    },
    [doc, updateConfiguration]
  )

  const handleMermaidThemeChange = useCallback(
    (mermaidTheme: TMermaidTheme) => {
      if (!doc) return
      updateConfiguration({
        appearance: {
          ...doc.configuration?.appearance,
          mermaidTheme,
        },
      })
    },
    [doc, updateConfiguration]
  )

  return {
    handleThemeChange,
    handleBackgroundChange,
    handleMermaidThemeChange,
  }
}
