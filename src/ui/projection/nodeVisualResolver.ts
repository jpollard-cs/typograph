import { resolveNodeTypeStyle } from '../../core/nodeTypeStyles'
import { resolveNodeRenderColors, type NodeRenderColors } from '../../core/themeUtils'

import type { TGraphDoc, TTheme } from '../../core/graphSchema'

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
      const key = colorRequestKey(request)
      const cached = renderColors.get(key)
      if (cached) return cached

      const resolved = resolveNodeRenderColors({
        theme,
        kind: request.kind,
        isRemote: request.isRemote,
        bgColor: request.bgColor,
        textColor: request.textColor,
        borderColor: request.borderColor,
      })
      renderColors.set(key, resolved)
      return resolved
    },
  }
}
