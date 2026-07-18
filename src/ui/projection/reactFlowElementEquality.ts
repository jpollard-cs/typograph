import type { AppEdge, AppNode } from '../../types/reactflow'

function stringArrayEqual(a: readonly string[] | undefined, b: readonly string[] | undefined) {
  const arrA = a ?? []
  const arrB = b ?? []
  if (arrA.length !== arrB.length) return false
  for (let i = 0; i < arrA.length; i++) {
    if (arrA[i] !== arrB[i]) return false
  }
  return true
}

function availableTypesEqual(
  a: AppNode['data']['availableTypes'],
  b: AppNode['data']['availableTypes']
): boolean {
  const arrA = a ?? []
  const arrB = b ?? []
  if (arrA.length !== arrB.length) return false

  for (let i = 0; i < arrA.length; i++) {
    const typeA = arrA[i]
    const typeB = arrB[i]
    if (typeA.type !== typeB.type) return false
    if (typeA.label !== typeB.label) return false
    if (typeA.icon !== typeB.icon) return false
    if (typeA.remoteIcon !== typeB.remoteIcon) return false
  }

  return true
}

function stringRecordEqual(
  a: Readonly<Record<string, string>> | undefined,
  b: Readonly<Record<string, string>> | undefined
): boolean {
  const recA = a ?? {}
  const recB = b ?? {}
  const keysA = Object.keys(recA)
  const keysB = Object.keys(recB)
  if (keysA.length !== keysB.length) return false

  for (const key of keysA) {
    if (recA[key] !== recB[key]) return false
  }

  return true
}

export function areProjectedNodesEqual(a: AppNode, b: AppNode): boolean {
  if (a.id !== b.id || a.type !== b.type) return false
  if (a.position.x !== b.position.x || a.position.y !== b.position.y) return false
  if (a.width !== b.width || a.height !== b.height) return false
  if (a.parentId !== b.parentId || a.zIndex !== b.zIndex) return false
  if (a.hidden !== b.hidden || a.selected !== b.selected || a.dragging !== b.dragging) return false
  if (a.draggable !== b.draggable) return false

  const dataA = a.data
  const dataB = b.data
  const scalarFields = [
    'label',
    'kind',
    'description',
    'descriptionPanelHeight',
    'graphId',
    'remoteIndicatorIcon',
    'bgColor',
    'bgOpacity',
    'textColor',
    'customBgColor',
    'customTextColor',
    'borderColor',
    'renderBgColor',
    'renderTextColor',
    'renderMutedColor',
    'renderBorderColor',
    'contentBgColor',
    'readOnly',
    'height',
    'selectionCount',
    'nodeCount',
    'compactHandleMask',
    'isGroupSelected',
    'isDragTarget',
    'isDragLeaving',
    'nestingDepth',
    'linkMode',
    'isLinkModeFirstNode',
    'mermaidTheme',
    'mermaidDarkMode',
  ] as const

  for (const field of scalarFields) {
    if (dataA[field] !== dataB[field]) return false
  }

  const lineageA = dataA.lineageBadge
  const lineageB = dataB.lineageBadge
  if (lineageA?.direction !== lineageB?.direction) return false
  if ((lineageA === null) !== (lineageB === null)) return false
  if (!stringArrayEqual(dataA.quickActionTypeIds, dataB.quickActionTypeIds)) return false
  if (!availableTypesEqual(dataA.availableTypes, dataB.availableTypes)) return false
  if (!stringRecordEqual(dataA.mermaidThemeVariables, dataB.mermaidThemeVariables)) return false

  return true
}

function markersEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false

  const markerA = a as Record<string, unknown>
  const markerB = b as Record<string, unknown>
  return (
    markerA.type === markerB.type &&
    markerA.color === markerB.color &&
    markerA.width === markerB.width &&
    markerA.height === markerB.height &&
    markerA.markerUnits === markerB.markerUnits &&
    markerA.orient === markerB.orient &&
    markerA.strokeWidth === markerB.strokeWidth
  )
}

export function areProjectedEdgesEqual(a: AppEdge, b: AppEdge): boolean {
  if (a.id !== b.id) return false
  if (a.source !== b.source || a.target !== b.target) return false
  if (a.sourceHandle !== b.sourceHandle || a.targetHandle !== b.targetHandle) return false
  if (a.label !== b.label || a.type !== b.type || a.animated !== b.animated) return false
  if (a.selected !== b.selected || a.hidden !== b.hidden || a.zIndex !== b.zIndex) return false
  if (!markersEqual(a.markerStart, b.markerStart)) return false
  if (!markersEqual(a.markerEnd, b.markerEnd)) return false

  const styleA = a.style ?? {}
  const styleB = b.style ?? {}
  if (styleA.stroke !== styleB.stroke) return false
  if (styleA.strokeWidth !== styleB.strokeWidth) return false
  if (styleA.strokeDasharray !== styleB.strokeDasharray) return false

  const dataA = a.data ?? {}
  const dataB = b.data ?? {}
  if (dataA.pathType !== dataB.pathType) return false
  if (dataA.arrowDirection !== dataB.arrowDirection) return false
  if (dataA.readOnly !== dataB.readOnly) return false

  return true
}
