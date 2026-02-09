import { MarkerType } from '@xyflow/react'
import { useCallback, useEffect, useMemo } from 'react'

import { getMermaidThemeConfig } from '../../core/themeUtils'
import { Edge as DomainEdge } from '../../modules/diagram/domain/models/Edge'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { Node as DomainNode } from '../../modules/diagram/domain/models/Node'
import { AppEdge, AppNode } from '../../types/reactflow'
import { computeLineageVisibility, LineageResult } from '../utils/lineageUtils'

interface UseGraphSyncProps {
  doc: GraphDocument | undefined

  version: number
  setRFNodes: React.Dispatch<React.SetStateAction<AppNode[]>>
  setRFEdges: React.Dispatch<React.SetStateAction<AppEdge[]>>
  updateNode: (id: string, updates: Partial<Omit<DomainNode, 'data'>> & { data?: unknown }) => void
  updateEdge: (id: string, updates: Partial<DomainEdge>) => void
  removeEdge: (id: string) => void
  // Interaction states for node styling
  activeNodeDetails?: DomainNode | null
  onOpenDetails: (id: string) => void
  addNeighborWrapper: (type: string, sourceId: string, side?: string) => void
  addReferencedNeighbor: (sourceId: string) => void
  deleteNodeWrapper: (id: string) => void
  handleStartLinkMode: (id: string) => void
  handleLinkModeTap: (id: string) => void
  linkMode: boolean
  linkModeFirstNode: string | null
  groupMode: boolean
  groupModeNodes: Set<string>
  dragTargetGroupId: string | null
  dragLeavingGroupId: string | null
  // Lineage mode for filtering visible nodes
  lineageMode: { nodeId: string; direction: 'upstream' | 'downstream' } | null
  // Handler to exit lineage mode (for node badge click)
  onExitLineageMode?: () => void
}

export function useGraphSync({
  doc,
  version,
  setRFNodes,
  setRFEdges,
  updateNode,
  updateEdge,
  removeEdge,
  onOpenDetails,
  addNeighborWrapper,
  addReferencedNeighbor,
  deleteNodeWrapper,
  handleStartLinkMode,
  handleLinkModeTap,
  linkMode,
  linkModeFirstNode,
  groupMode,
  groupModeNodes,
  dragTargetGroupId,
  dragLeavingGroupId,
  lineageMode,
  onExitLineageMode,
}: UseGraphSyncProps) {
  // Extract appearance config to stable values
  const appearanceConfig = useMemo(
    () => ({
      mermaidTheme: getMermaidThemeConfig(doc?.theme || 'light').theme,
      mermaidThemeVariables: getMermaidThemeConfig(doc?.theme || 'light').themeVariables,
    }),
    [doc?.theme]
  )

  // Compute lineage visibility if active
  // Include version to recompute when edges are added/deleted
  const lineageVisibility: LineageResult | null = useMemo(() => {
    if (!lineageMode || !doc) return null
    // Convert domain nodes/edges to the format expected by lineageUtils
    const nodes = doc.nodes.map((n) => ({ id: n.id.toString(), parentId: n.parentId }))
    const edges = doc.edges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      arrowDirection: e.style?.arrowDirection,
    }))
    return computeLineageVisibility(lineageMode.nodeId, lineageMode.direction, nodes, edges)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version triggers recompute on edge changes
  }, [lineageMode, doc, version])

  const toRFNode = useCallback(
    (n: DomainNode): AppNode => {
      const typeDef = doc?.configuration?.nodeTypes?.find((t) => t.type === n.type)

      // Determine node type: use 'group' for nodes with a 'group' type or if they have children
      const hasChildren = doc?.nodes.some((node) => node.parentId === n.id.toString())
      const nodeType = n.type === 'group' || hasChildren ? 'group' : 'box'

      // For group nodes, get dimensions from data if available
      // NodeData.toDTO() reliably includes width/height (extracted from customData)
      const isGroupNode = nodeType === 'group'

      // Use toDTO() to get the full data object with customData merged
      const dataDTO =
        typeof n.data?.toDTO === 'function'
          ? n.data.toDTO()
          : (n.data as unknown as Record<string, unknown>)
      let groupWidth = (dataDTO?.width as number) || undefined
      let groupHeight = (dataDTO?.height as number) || undefined

      if (isGroupNode && (!groupWidth || !groupHeight)) {
        // Fallback size to prevent tiny nodes if data is missing
        groupWidth = groupWidth || 300
        groupHeight = groupHeight || 200
      }

      // Calculate nesting depth for z-index
      // CRITICAL: Group nodes must render BELOW their children
      // Otherwise the group background covers children and makes them unclickable
      let nestingDepth = 0
      let parentId = n.parentId
      while (parentId && doc) {
        nestingDepth++
        const parent = doc.nodes.find((node) => node.id.toString() === parentId)
        parentId = parent?.parentId
      }

      // Z-index strategy:
      // - Groups at depth D get z-index = D * 1000
      // - Non-group children at depth D get z-index = D * 1000 + 500
      // Increased gap to prevent overlap issues
      const zIndex = isGroupNode ? nestingDepth * 1000 : nestingDepth * 1000 + 500

      // Clear orphaned parentId if parent doesn't exist
      // This prevents ReactFlow "Parent node not found" errors
      let effectiveParentId = n.parentId
      if (effectiveParentId && doc) {
        const parentExists = doc.nodes.some((node) => node.id.toString() === effectiveParentId)
        if (!parentExists) {
          effectiveParentId = undefined
        }
      }

      return {
        id: n.id.toString(),
        type: nodeType,
        position: { x: n.position.x, y: n.position.y },
        zIndex, // Ensure proper layering of nested groups
        parentId: effectiveParentId, // ReactFlow uses parentId for subgraphs
        draggable: true, // Enable dragging
        dragHandle: isGroupNode ? '.group-drag-handle' : undefined, // Restrict group dragging to header
        // extent: n.parentId ? ('parent' as const) : undefined, // Removed to allow dragging out to detach
        // Set explicit dimensions for group nodes
        ...(isGroupNode && groupWidth ? { width: groupWidth } : {}),
        ...(isGroupNode && groupHeight ? { height: groupHeight } : {}),
        style: isGroupNode
          ? {
              width: groupWidth || 300,
              height: groupHeight || 200,
            }
          : undefined,
        data: {
          label: n.label,
          kind: n.type,
          description: n.data.description,
          graphId: (dataDTO?.graphId as string) || undefined,
          bgColor: n.data.bgColor ?? typeDef?.style?.bgColor,
          bgOpacity: n.data.bgOpacity,
          textColor: n.data.textColor ?? typeDef?.style?.textColor,
          customBgColor: n.data.bgColor,
          customTextColor: n.data.textColor,
          borderColor: (dataDTO?.borderColor as string) || undefined,
          contentBgColor: (dataDTO?.contentBgColor as string) || undefined,
          // Dimensions for group nodes
          height: groupHeight,
          // Interactions

          onOpenDetails,
          selectionCount: 0, // Simplified for now
          availableTypes: doc?.configuration?.nodeTypes || [],
          quickActionTypeIds: doc?.configuration?.quickActionTypes || undefined,
          mermaidTheme: appearanceConfig.mermaidTheme,
          mermaidThemeVariables: appearanceConfig.mermaidThemeVariables,
          // Handlers
          addNeighbor: addNeighborWrapper,
          onAddReferencedNeighbor: addReferencedNeighbor,
          onDeleteNode: deleteNodeWrapper,
          onStartLinkMode: handleStartLinkMode,
          onLinkModeTap: handleLinkModeTap,
          linkMode,
          isLinkModeFirstNode: linkMode && linkModeFirstNode === n.id.toString(),
          onResize: (width: number, height: number) => {
            updateNode(n.id.toString(), { data: { width, height } })
          },
          // Phase 2: Group Mode Visual Feedback
          isGroupSelected: groupMode && groupModeNodes.has(n.id.toString()),
          // Drag-to-Group Feedback
          isDragTarget: dragTargetGroupId === n.id.toString(),
          isDragLeaving: dragLeavingGroupId === n.id.toString(),
          nestingDepth,
          // Lineage badge - show on the target node
          lineageBadge:
            lineageMode && lineageMode.nodeId === n.id.toString()
              ? { direction: lineageMode.direction, onExit: onExitLineageMode }
              : null,
        },
        selected: false, // Managed by RF internal state? No, controlled.
        // Hide nodes not in lineage when lineage mode is active
        hidden: lineageVisibility ? !lineageVisibility.visibleNodeIds.has(n.id.toString()) : false,
      }
    },
    [
      doc,
      appearanceConfig,
      onOpenDetails,
      addNeighborWrapper,
      addReferencedNeighbor,
      deleteNodeWrapper,
      handleStartLinkMode,
      handleLinkModeTap,
      linkMode,
      linkModeFirstNode,
      updateNode,
      groupMode,
      groupModeNodes,
      dragTargetGroupId,
      dragLeavingGroupId,
      lineageVisibility,
      lineageMode,
      onExitLineageMode,
    ]
  )

  const toRFEdge = useCallback(
    (e: DomainEdge) => {
      const arrowDirection = e.style?.arrowDirection || 'to-target'
      const edgeColor = e.style?.color || 'var(--accent)'

      // Only set default markerEnd if direction is to-target (default)
      // SmartEdge will handle other directions
      // Determine markers based on direction
      const markerType = {
        type: MarkerType.ArrowClosed,
        color: edgeColor,
      }

      let markerEnd = undefined
      let markerStart = undefined

      if (arrowDirection === 'to-target' || arrowDirection === 'both') {
        markerEnd = markerType
      }
      if (arrowDirection === 'to-source' || arrowDirection === 'both') {
        markerStart = markerType
      }

      return {
        id: e.id.toString(),
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
        label: e.label ?? '',
        type: 'smart' as const,
        animated: e.style?.animated ?? true,
        markerEnd,
        markerStart,
        style: {
          strokeDasharray: e.style?.dashed ? '6 4' : undefined,
          stroke: e.style?.color || 'var(--accent)',
          strokeWidth: e.style?.width,
        },
        data: {
          onDelete: removeEdge,
          onLabelChange: (id: string, label: string) => updateEdge(id, { label }),
          onStyleChange: (id: string, style: Record<string, unknown>) =>
            updateEdge(id, { style: style as DomainEdge['style'] }),
          pathType: e.style?.type || 'default',
          arrowDirection,
        },
      }
    },
    [removeEdge, updateEdge]
  )

  const stringArrayEqual = (a: unknown, b: unknown): boolean => {
    const arrA = Array.isArray(a) ? (a as string[]) : []
    const arrB = Array.isArray(b) ? (b as string[]) : []
    if (arrA.length !== arrB.length) return false
    for (let i = 0; i < arrA.length; i++) {
      if (arrA[i] !== arrB[i]) return false
    }
    return true
  }

  const availableTypesEqual = (a: unknown, b: unknown): boolean => {
    const arrA = Array.isArray(a) ? (a as Array<Record<string, unknown>>) : []
    const arrB = Array.isArray(b) ? (b as Array<Record<string, unknown>>) : []
    if (arrA.length !== arrB.length) return false

    for (let i = 0; i < arrA.length; i++) {
      const typeA = arrA[i]
      const typeB = arrB[i]
      if (!typeA || !typeB) return false
      if (typeA.type !== typeB.type) return false
      if (typeA.label !== typeB.label) return false
      if (typeA.icon !== typeB.icon) return false
    }

    return true
  }

  // Helper: Deep compare nodes to avoid unnecessary updates
  // We ignore callbacks in data and focus on visual properties
  const nodesEqual = (a: AppNode, b: AppNode): boolean => {
    if (a.id !== b.id) return false
    if (a.type !== b.type) return false
    // compare position (float tolerance not strictly needed as they are usually same numbers, but exact check is fine)
    if (a.position.x !== b.position.x) return false
    if (a.position.y !== b.position.y) return false
    if (a.width !== b.width) return false
    if (a.height !== b.height) return false
    if (a.parentId !== b.parentId) return false
    if (a.zIndex !== b.zIndex) return false
    if (a.hidden !== b.hidden) return false
    if (a.selected !== b.selected) return false
    if (a.dragging !== b.dragging) return false

    // Data Comparison - explicitly check visual fields
    const d1 = a.data as Record<string, unknown>
    const d2 = b.data as Record<string, unknown>

    if (d1.label !== d2.label) return false
    if (d1.kind !== d2.kind) return false
    if (d1.description !== d2.description) return false
    if (d1.graphId !== d2.graphId) return false
    if (d1.bgColor !== d2.bgColor) return false
    if (d1.bgOpacity !== d2.bgOpacity) return false
    if (d1.textColor !== d2.textColor) return false
    if (d1.borderColor !== d2.borderColor) return false
    if (d1.contentBgColor !== d2.contentBgColor) return false
    if (d1.isGroupSelected !== d2.isGroupSelected) return false
    if (d1.isDragTarget !== d2.isDragTarget) return false
    if (d1.isDragLeaving !== d2.isDragLeaving) return false
    if (d1.nestingDepth !== d2.nestingDepth) return false

    // Check lineage badge structure
    const lb1 = d1.lineageBadge as { direction: string } | null
    const lb2 = d2.lineageBadge as { direction: string } | null
    if (lb1?.direction !== lb2?.direction) return false
    if ((lb1 === null) !== (lb2 === null)) return false

    // Link mode state - required for nodes to update when entering/exiting link mode
    if (d1.linkMode !== d2.linkMode) return false
    if (d1.isLinkModeFirstNode !== d2.isLinkModeFirstNode) return false
    if (!stringArrayEqual(d1.quickActionTypeIds, d2.quickActionTypeIds)) return false
    if (!availableTypesEqual(d1.availableTypes, d2.availableTypes)) return false

    // Ignore callbacks (onDelete, etc) as they are recreated but functionally same
    return true
  }

  // Sync Domain -> RF
  useEffect(() => {
    if (!doc) return

    setRFNodes((currentNodes) => {
      const uiStateMap = new Map(
        currentNodes.map((n) => [
          n.id,
          {
            selected: n.selected,
            dragging: n.dragging,
            position: n.position,
            width: n.width,
            height: n.height,
            measured: n.measured,
            style: n.style,
            parentId: n.parentId,
          },
        ])
      )

      // Sort nodes to ensure parents are always before children
      // This fixes "Parent node not found" errors in React Flow
      const sortedDomainNodes = [...doc.nodes]
      const nodeMap = new Map(sortedDomainNodes.map((n) => [n.id.toString(), n]))
      const visited = new Set<string>()
      const result: typeof doc.nodes = []

      const visit = (n: (typeof doc.nodes)[0]) => {
        if (visited.has(n.id.toString())) return

        // If this node has a parent, ensure parent is visited first
        if (n.parentId) {
          const parent = nodeMap.get(n.parentId)
          if (parent) {
            visit(parent)
          } else {
            // Orphaned node: parent doesn't exist
            // We'll clear the parentId in toRFNode to avoid ReactFlow errors
            console.warn(
              `[App] Orphaned node ${n.id.toString()} has parentId=${n.parentId} but parent not found.`
            )
          }
        }

        visited.add(n.id.toString())
        result.push(n)
      }

      sortedDomainNodes.forEach((n) => visit(n))

      // 1. Generate the CANDIDATE new list of nodes
      const candidateNodes = result.map((n: DomainNode) => {
        const fresh = toRFNode(n)
        const ui = uiStateMap.get(fresh.id)

        if (ui) {
          // Preserve UI state if matching node exists

          // CRITICAL: If parentId changed, the coordinate system changed (World <-> Local).
          // We MUST NOT use the old UI position (ui.position) in the new context.
          const parentChanged = ui.parentId !== fresh.parentId

          if (parentChanged) {
            // console.log(`[App] Parent Change Detected for ${fresh.id}: ${ui.parentId} -> ${fresh.parentId}`)
          }

          // Polyfill measured for new nodes (or reparented ones) if we have dimensions
          const syntheticMeasured =
            fresh.width && fresh.height ? { width: fresh.width, height: fresh.height } : undefined

          return {
            ...fresh,
            selected: ui.selected,
            // If parent changed, we force dragging to false to snap to the new correct context
            dragging: parentChanged ? false : ui.dragging,
            // If dragging and parent didn't change, trust UI position to prevent snapping back.
            // If parent changed, ALWAYS use fresh position (converted by domain logic).
            position: !parentChanged && ui.dragging ? ui.position : fresh.position,

            // Dimensions Logic:
            // 1. Groups: Always use fresh (domain) dimensions
            // 2. Reparenting: Use OLD measured dimensions as explicit fallback (smooth transition)
            // 3. Normal: Use UI dimensions to avoid flicker
            width:
              fresh.type === 'group'
                ? fresh.width
                : parentChanged
                  ? (ui.measured?.width ?? ui.width)
                  : ui.width,
            height:
              fresh.type === 'group'
                ? fresh.height
                : parentChanged
                  ? (ui.measured?.height ?? ui.height)
                  : ui.height,

            // Measured Logic (Prevents Error #015):
            // 1. Groups: Start with fresh.measured, fallback to synthetic (if new), finally ui.measured
            // 2. Normal: Use ui.measured, fallback to synthetic
            // This ensures we ALWAYS provide a 'measured' object if we know the size, even for new nodes.
            measured:
              fresh.type === 'group'
                ? fresh.measured || ui.measured || syntheticMeasured
                : ui.measured || syntheticMeasured,

            // Z-Index Boost for Selection/Dragging to ensure visibility above siblings
            zIndex: (fresh.zIndex ?? 0) + (ui.selected || ui.dragging ? 100 : 0),

            // For groups, ALWAYS use fresh style (contains width/height from domain)
            // For other nodes, preserve UI style to avoid flicker
            style: fresh.type === 'group' ? fresh.style : ui.style || fresh.style,
          }
        }
        return fresh
      })

      // 2. Optimization: Check if the list is actually different from currentNodes
      if (candidateNodes.length === currentNodes.length) {
        let hasChanges = false
        for (let i = 0; i < candidateNodes.length; i++) {
          if (!nodesEqual(candidateNodes[i], currentNodes[i])) {
            hasChanges = true
            break
          }
        }
        if (!hasChanges) {
          // console.log('[useGraphSync] Skipping node update - no visual changes')
          return currentNodes // Return STRICT EQUAL reference to prevent rerender
        }
      }

      return candidateNodes
    })

    setRFEdges((currentEdges) => {
      // Similar logic for edges
      const uiStateMap = new Map(currentEdges.map((e) => [e.id, { selected: e.selected }]))

      return doc.edges.map((e) => {
        const fresh = toRFEdge(e)
        const ui = uiStateMap.get(fresh.id)
        if (ui) {
          return { ...fresh, selected: ui.selected }
        }
        return fresh
      })
    })
  }, [doc, version, toRFNode, toRFEdge, setRFNodes, setRFEdges])
}
