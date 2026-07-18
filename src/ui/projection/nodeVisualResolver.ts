import { projectNodeColorsForVision } from './colorVisionPalette'
import { resolveNodeTypeStyle } from '../../core/nodeTypeStyles'
import { resolveNodeRenderColors, type NodeRenderColors } from '../../core/themeUtils'

import type { TGraphDoc, TTheme } from '../../core/graphSchema'
import type { ColorVisionMode } from '../../services/preferences'

type NodeTypeDefinition = NonNullable<NonNullable<TGraphDoc['configuration']>['nodeTypes']>[number]

export interface NodeColorRequest {
  bgColor: string | undefined
  borderColor: string | undefined
  isRemote: boolean
  kind: string
  textColor: string | undefined
}

export interface NodeVisualResolver {
  colorsFor(request: NodeColorRequest): NodeRenderColors
  styleFor(kind: string): ReturnType<typeof resolveNodeTypeStyle>
}

interface NodeVisualResolverOptions {
  colorVisionMode: ColorVisionMode
  nodeTypes: NodeTypeDefinition[] | undefined
  theme: TTheme
}

function colorRequestKey(request: NodeColorRequest): string {
  return JSON.stringify([
    request.kind,
    request.isRemote,
    request.bgColor,
    request.textColor,
    request.borderColor,
  ])
}

export function createNodeVisualResolver({
  colorVisionMode,
  nodeTypes,
  theme,
}: NodeVisualResolverOptions): NodeVisualResolver {
  const typeStyles = new Map<string, ReturnType<typeof resolveNodeTypeStyle>>()
  const renderColors = new Map<string, NodeRenderColors>()

  return {
    styleFor(kind) {
      if (!typeStyles.has(kind)) {
        typeStyles.set(kind, resolveNodeTypeStyle(nodeTypes, kind, theme))
      }
      return typeStyles.get(kind)
    },

    colorsFor(request) {
      const projectedColors = projectNodeColorsForVision({
        colors: {
          bgColor: request.bgColor,
          borderColor: request.borderColor,
          textColor: request.textColor,
        },
        isRemote: request.isRemote,
        kind: request.kind,
        mode: colorVisionMode,
        theme,
      })
      const key = colorRequestKey({ ...request, ...projectedColors })
      const cached = renderColors.get(key)
      if (cached) return cached

      const resolved = resolveNodeRenderColors({
        theme,
        kind: request.kind,
        isRemote: request.isRemote,
        bgColor: projectedColors.bgColor,
        textColor: projectedColors.textColor,
        borderColor: projectedColors.borderColor,
      })
      renderColors.set(key, resolved)
      return resolved
    },
  }
}
