import { MarkerType } from '@xyflow/react'

import { resolveNodeTypeStyle } from '../../core/nodeTypeStyles'
import { resolveMermaidAppearanceConfig, resolveNodeRenderColors } from '../../core/themeUtils'

import type { TTypographDocument } from '../../core/document'
import type { TGraphNode } from '../../core/graphSchema'
import type { AppEdge, AppNode } from '../../types/reactflow'

export interface ViewerElements {
  edges: AppEdge[]
  nodes: AppNode[]
}

function semanticKind(node: TGraphNode): string {
  return typeof node.data.kind === 'string' && node.data.kind.length > 0
    ? node.data.kind
    : node.type
}

function validParentId(
  node: TGraphNode,
  nodesById: ReadonlyMap<string, TGraphNode>
): string | undefined {
  if (!node.parentId || !nodesById.has(node.parentId)) return undefined

  const seen = new Set([node.id])
  let candidate: string | undefined = node.parentId
  while (candidate) {
    if (seen.has(candidate)) return undefined
    seen.add(candidate)
    candidate = nodesById.get(candidate)?.parentId
  }
  return node.parentId
}

function nestingDepth(node: TGraphNode, nodesById: ReadonlyMap<string, TGraphNode>): number {
  const seen = new Set([node.id])
  let depth = 0
  let parentId = validParentId(node, nodesById)

  while (parentId) {
    if (seen.has(parentId)) return 0
    seen.add(parentId)
    depth += 1
    parentId = nodesById.get(parentId)?.parentId
  }
  return depth
}

export function toViewerElements(document: TTypographDocument): ViewerElements {
  const theme = document.theme ?? 'neutral'
  const nodeTypes = document.configuration.nodeTypes ?? []
  const nodesById = new Map(document.snapshot.nodes.map((node) => [node.id, node]))
  const parents = new Set(
    document.snapshot.nodes
      .map((node) => node.parentId)
      .filter((parentId): parentId is string => Boolean(parentId))
  )
  const mermaid = resolveMermaidAppearanceConfig(theme, {
    mermaidTheme: document.configuration.appearance?.mermaidTheme,
    mermaidThemeVariables: document.configuration.appearance?.mermaidThemeVariables,
  })

  const nodes: AppNode[] = document.snapshot.nodes.map((node) => {
    const kind = semanticKind(node)
    const typeStyle = resolveNodeTypeStyle(nodeTypes, kind, theme)
    const graphId = typeof node.data.graphId === 'string' ? node.data.graphId : undefined
    const typeDefinition = nodeTypes.find((definition) => definition.type === kind)
    const background = node.data.bgColor ?? typeStyle?.bgColor
    const text = node.data.textColor ?? typeStyle?.textColor
    const border = node.data.borderColor ?? typeStyle?.borderColor
    const colors = resolveNodeRenderColors({
      theme,
      kind,
      isRemote: Boolean(graphId),
      bgColor: background,
      textColor: text,
      borderColor: border,
    })
    const isGroup = node.type === 'group' || parents.has(node.id)
    const width = isGroup ? (node.data.width ?? 300) : undefined
    const height = isGroup ? (node.data.height ?? 200) : undefined
    const depth = nestingDepth(node, nodesById)

    return {
      id: node.id,
      type: isGroup ? 'group' : 'box',
      position: node.position,
      parentId: validParentId(node, nodesById),
      draggable: false,
      dragHandle: isGroup ? '.group-drag-handle' : undefined,
      zIndex: isGroup ? depth * 1000 : depth * 1000 + 500,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
      style: isGroup ? { width, height } : undefined,
      data: {
        ...node.data,
        label: node.label,
        kind,
        graphId,
        remoteIndicatorIcon: graphId
          ? node.data.remoteIcon || typeDefinition?.remoteIcon || 'fa-solid fa-up-right-from-square'
          : undefined,
        bgColor: background,
        textColor: text,
        borderColor: border,
        customBgColor: node.data.bgColor,
        customTextColor: node.data.textColor,
        renderBgColor: colors.bgColor,
        renderTextColor: colors.textColor,
        renderMutedColor: colors.mutedColor,
        renderBorderColor: colors.borderColor,
        availableTypes: nodeTypes,
        quickActionTypeIds: document.configuration.quickActionTypes,
        mermaidTheme: mermaid.theme,
        mermaidThemeVariables: mermaid.themeVariables,
        mermaidDarkMode: mermaid.darkMode,
        readOnly: true,
        nestingDepth: depth,
        nodeCount: document.snapshot.nodes.length,
        height,
      },
      selected: false,
    }
  })

  const edges: AppEdge[] = document.snapshot.edges.map((edge) => {
    const arrowDirection = edge.style?.arrowDirection ?? 'to-target'
    const color = edge.style?.color ?? 'var(--accent)'
    const marker = { type: MarkerType.ArrowClosed, color }

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      label: edge.label ?? '',
      type: 'smart',
      animated: edge.style?.animated ?? true,
      markerEnd: arrowDirection === 'to-target' || arrowDirection === 'both' ? marker : undefined,
      markerStart: arrowDirection === 'to-source' || arrowDirection === 'both' ? marker : undefined,
      style: {
        strokeDasharray: edge.style?.dashed ? '6 4' : undefined,
        stroke: color,
        strokeWidth: edge.style?.width,
      },
      data: {
        ...edge.data,
        pathType: edge.style?.type ?? 'default',
        arrowDirection,
        readOnly: true,
      },
    }
  })

  return { edges, nodes }
}
