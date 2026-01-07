import { useCallback } from 'react'

import type { TTheme, TMermaidTheme, TBackgroundPattern } from '../../core/graphSchema'
import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseThemeHandlersOptions {
  doc: GraphDocument | null
  domainUpdateTheme: (theme: TTheme) => void
  domainUpdateConfiguration: (config: GraphDocument['configuration']) => void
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
  domainUpdateTheme,
  domainUpdateConfiguration,
}: UseThemeHandlersOptions): UseThemeHandlersReturn {
  const handleThemeChange = useCallback(
    (theme: TTheme) => {
      if (!doc) return
      domainUpdateTheme(theme)
    },
    [doc, domainUpdateTheme]
  )

  const handleBackgroundChange = useCallback(
    (background: TBackgroundPattern) => {
      if (!doc) return
      domainUpdateConfiguration({
        appearance: {
          ...doc.configuration?.appearance,
          background,
        },
      })
    },
    [doc, domainUpdateConfiguration]
  )

  const handleMermaidThemeChange = useCallback(
    (mermaidTheme: TMermaidTheme) => {
      if (!doc) return
      domainUpdateConfiguration({
        appearance: {
          ...doc.configuration?.appearance,
          mermaidTheme,
        },
      })
    },
    [doc, domainUpdateConfiguration]
  )

  return {
    handleThemeChange,
    handleBackgroundChange,
    handleMermaidThemeChange,
  }
}
