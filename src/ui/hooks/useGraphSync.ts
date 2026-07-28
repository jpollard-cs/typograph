import { MarkerType } from '@xyflow/react'
import { useCallback, useEffect, useMemo } from 'react'

import { resolveMermaidAppearanceConfig } from '../../core/themeUtils'
import { Edge as DomainEdge } from '../../modules/diagram/domain/models/Edge'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { Node as DomainNode } from '../../modules/diagram/domain/models/Node'
import { AppEdge, AppNode } from '../../types/reactflow'
import { createNodeVisualResolver } from '../projection/nodeVisualResolver'
import {
  areProjectedEdgesEqual,
  areProjectedNodesEqual,
} from '../projection/reactFlowElementEquality'
import { buildCompactHandleMasks } from '../utils/compactHandles'
import { isLargeGraph } from '../utils/graphPerformance'
import { computeLineageVisibility, LineageResult } from '../utils/lineageUtils'
import { reconcileById } from '../utils/reconcileById'

import type { TTheme } from '../../core/graphSchema'
import type { ColorVisionMode } from '../../services/preferences'

interface UseGraphSyncProps {
  doc: GraphDocument | undefined
  colorVisionMode: ColorVisionMode
  renderTheme: TTheme
  version: number
  setRFNodes: React.Dispatch<React.SetStateAction<AppNode[]>>
  setRFEdges: React.Dispatch<React.SetStateAction<AppEdge[]>>
  setNodeData: (id: string, data: Record<string, unknown>) => void
  relabelEdge: (id: string, label: string) => void
  restyleEdge: (id: string, style: NonNullable<DomainEdge['style']>) => void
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
  // Hide nodes that have no edges
  hideUnlinked?: boolean
  readOnly?: boolean
}

export function useGraphSync({
  doc,
  colorVisionMode,
  renderTheme,
  version,
  setRFNodes,
  setRFEdges,
  setNodeData,
  relabelEdge,
  restyleEdge,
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
  hideUnlinked,
  readOnly = false,
}: UseGraphSyncProps) {
  // The aggregate mutates in place; version is the repository's explicit change signal.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const domainNodes = useMemo(() => doc?.nodes ?? [], [doc, version])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const domainEdges = useMemo(() => doc?.edges ?? [], [doc, version])

  // Extract appearance config to stable values
  const appearanceConfig = useMemo(
    () =>
      resolveMermaidAppearanceConfig(renderTheme, {
        mermaidTheme: doc?.configuration?.appearance?.mermaidTheme,
        mermaidThemeVariables: doc?.configuration?.appearance?.mermaidThemeVariables,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version signals in-place appearance mutations
    [
      renderTheme,
      doc?.configuration?.appearance?.mermaidTheme,
      doc?.configuration?.appearance?.mermaidThemeVariables,
      version,
    ]
  )

  // Compute lineage visibility if active
  // Include version to recompute when edges are added/deleted
  const lineageVisibility: LineageResult | null = useMemo(() => {
    if (!lineageMode || !doc) return null
    // Convert domain nodes/edges to the format expected by lineageUtils
    const nodes = domainNodes.map((n) => ({ id: n.id.toString(), parentId: n.parentId }))
    const edges = domainEdges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      arrowDirection: e.style?.arrowDirection,
    }))
    return computeLineageVisibility(lineageMode.nodeId, lineageMode.direction, nodes, edges)
  }, [lineageMode, doc, domainEdges, domainNodes])

  // Memoize node lookups to avoid O(N²) operations inside toRFNode
  // These Maps/Sets enable O(1) lookups instead of O(N) .find()/.some()
  const nodeMap = useMemo(() => {
    return new Map(domainNodes.map((n) => [n.id.toString(), n]))
  }, [domainNodes])

  const nodeChildrenSet = useMemo(() => {
    const setWithChildren = new Set<string>()
    domainNodes.forEach((n) => {
      if (n.parentId) setWithChildren.add(n.parentId)
    })
    return setWithChildren
  }, [domainNodes])

  const nodeTypeById = useMemo(() => {
    if (!doc?.configuration?.nodeTypes) return new Map<string, { remoteIcon?: string }>()
    return new Map(
      doc.configuration.nodeTypes.map((typeDef) => [
        typeDef.type,
        { remoteIcon: typeDef.remoteIcon },
      ])
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- doc mutates in place; version is required as the change signal
  }, [doc?.configuration?.nodeTypes, version])

  const nodeVisuals = useMemo(
    () =>
      createNodeVisualResolver({
        colorVisionMode,
        nodeTypes: doc?.configuration?.nodeTypes,
        theme: renderTheme,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version signals in-place type-system mutations
    [colorVisionMode, doc?.configuration?.nodeTypes, renderTheme, version]
  )
  const compactHandleMasks = useMemo(() => buildCompactHandleMasks(domainEdges), [domainEdges])

  const nestingDepthCache = useMemo(() => {
    const cache = new Map<string, number>()

    const computeDepth = (nodeId: string): number => {
      if (cache.has(nodeId)) return cache.get(nodeId)!
      const node = nodeMap.get(nodeId)
      if (!node || !node.parentId) {
        cache.set(nodeId, 0)
        return 0
      }
      const depth = 1 + computeDepth(node.parentId)
      cache.set(nodeId, depth)
      return depth
    }

    // Pre-compute all depths
    domainNodes.forEach((n) => computeDepth(n.id.toString()))
    return cache
  }, [domainNodes, nodeMap])

  // Compute set of node IDs that have at least one edge (for hideUnlinked feature)
  const linkedNodeIds = useMemo(() => {
    if (!hideUnlinked) return new Set<string>()
    const linked = new Set<string>()
    domainEdges.forEach((e) => {
      linked.add(e.source)
      linked.add(e.target)
    })
    // Also include nodes with children (groups) - they should never be hidden
    domainNodes.forEach((n) => {
      if (n.parentId) linked.add(n.parentId)
    })
    return linked
  }, [domainEdges, domainNodes, hideUnlinked])

  const orderedDomainNodes = useMemo(() => {
    if (!domainNodes.some((node) => node.parentId)) return domainNodes

    const visited = new Set<string>()
    const ordered: DomainNode[] = []

    const visit = (node: DomainNode) => {
      const nodeId = node.id.toString()
      if (visited.has(nodeId)) return

      if (node.parentId) {
        const parent = nodeMap.get(node.parentId)
        if (parent) {
          visit(parent)
        } else {
          console.warn(
            `[App] Orphaned node ${nodeId} has parentId=${node.parentId} but parent not found.`
          )
        }
      }

      visited.add(nodeId)
      ordered.push(node)
    }

    domainNodes.forEach(visit)
    return ordered
  }, [domainNodes, nodeMap])

  const toRFNode = useCallback(
    (n: DomainNode): AppNode => {
      // Use toDTO() to get the full data object with customData merged
      const dataDTO =
        typeof n.data?.toDTO === 'function'
          ? n.data.toDTO()
          : (n.data as unknown as Record<string, unknown>)

      const semanticKind = (dataDTO?.kind as string) || n.type
      const descriptionPanelHeight =
        typeof dataDTO?.descriptionPanelHeight === 'number'
          ? dataDTO.descriptionPanelHeight
          : undefined
      const resolvedTypeStyle = nodeVisuals.styleFor(semanticKind)
      const typeDef = nodeTypeById.get(semanticKind)
      const isRemoteReference = typeof dataDTO?.graphId === 'string' && dataDTO.graphId.length > 0
      const remoteIndicatorIcon =
        (dataDTO?.remoteIcon as string | undefined) ||
        typeDef?.remoteIcon ||
        'fa-solid fa-up-right-from-square'

      // Use memoized set for O(1) lookup instead of O(N)
      const hasChildren = nodeChildrenSet.has(n.id.toString())
      const nodeType = n.type === 'group' || hasChildren ? 'group' : 'box'

      // For group nodes, get dimensions from data if available
      // NodeData.toDTO() reliably includes width/height (extracted from customData)
      const isGroupNode = nodeType === 'group'

      let groupWidth = (dataDTO?.width as number) || undefined
      let groupHeight = (dataDTO?.height as number) || undefined
      const inheritedTypeStyle = resolvedTypeStyle
      const rawBgColor = n.data.bgColor ?? inheritedTypeStyle?.bgColor
      const rawTextColor = n.data.textColor ?? inheritedTypeStyle?.textColor
      const rawBorderColor = (dataDTO?.borderColor as string) ?? inheritedTypeStyle?.borderColor
      const renderColors = nodeVisuals.colorsFor({
        kind: semanticKind,
        isRemote: isRemoteReference,
        bgColor: rawBgColor,
        textColor: rawTextColor,
        borderColor: rawBorderColor,
      })

      if (isGroupNode && (!groupWidth || !groupHeight)) {
        // Fallback size to prevent tiny nodes if data is missing
        groupWidth = groupWidth || 300
        groupHeight = groupHeight || 200
      }

      // Use cached nesting depth for O(1) lookup
      const nestingDepth = nestingDepthCache.get(n.id.toString()) || 0

      // Z-index strategy:
      // - Groups at depth D get z-index = D * 1000
      // - Non-group children at depth D get z-index = D * 1000 + 500
      // Edge labels stay above these via .react-flow__edgelabel-renderer { z-index: 10000 }
      // in src/index.css (do not force selected-group z-index in CSS — that hid labels).
      const zIndex = isGroupNode ? nestingDepth * 1000 : nestingDepth * 1000 + 500

      // Clear orphaned parentId if parent doesn't exist
      // This prevents ReactFlow "Parent node not found" errors
      let effectiveParentId = n.parentId
      if (effectiveParentId) {
        // Use memoized map for O(1) lookup
        const parentExists = nodeMap.has(effectiveParentId)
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
        draggable: !readOnly,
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
          kind: semanticKind,
          description: n.data.description,
          descriptionPanelHeight,
          // Apply explicit per-node overrides first, then resolved type style
          // (base + active theme override) for deterministic color fallback.
          graphId: (dataDTO?.graphId as string) || undefined,
          remoteIndicatorIcon: isRemoteReference ? remoteIndicatorIcon : undefined,
          bgColor: rawBgColor,
          bgOpacity: n.data.bgOpacity,
          textColor: rawTextColor,
          customBgColor: n.data.bgColor,
          customTextColor: n.data.textColor,
          borderColor: rawBorderColor,
          renderBgColor: renderColors.bgColor,
          renderTextColor: renderColors.textColor,
          renderMutedColor: renderColors.mutedColor,
          renderBorderColor: renderColors.borderColor,
          contentBgColor: (dataDTO?.contentBgColor as string) || undefined,
          // Dimensions for group nodes
          height: groupHeight,
          // Interactions

          onOpenDetails,
          selectionCount: 0, // Simplified for now
          availableTypes: doc?.configuration?.nodeTypes || [],
          quickActionTypeIds: doc?.configuration?.quickActionTypes || undefined,
          mermaidTheme: appearanceConfig.theme,
          mermaidThemeVariables: appearanceConfig.themeVariables,
          mermaidDarkMode: appearanceConfig.darkMode,
          readOnly,
          // Handlers
          addNeighbor: readOnly ? undefined : addNeighborWrapper,
          onAddReferencedNeighbor: readOnly ? undefined : addReferencedNeighbor,
          onDeleteNode: readOnly ? undefined : deleteNodeWrapper,
          onStartLinkMode: readOnly ? undefined : handleStartLinkMode,
          onLinkModeTap: readOnly ? undefined : handleLinkModeTap,
          linkMode: !readOnly && linkMode,
          isLinkModeFirstNode: !readOnly && linkMode && linkModeFirstNode === n.id.toString(),
          onResize: readOnly
            ? undefined
            : (width: number, height: number) => {
                setNodeData(n.id.toString(), { width, height })
              },
          // Phase 2: Group Mode Visual Feedback
          isGroupSelected: groupMode && groupModeNodes.has(n.id.toString()),
          // Drag-to-Group Feedback
          isDragTarget: dragTargetGroupId === n.id.toString(),
          isDragLeaving: dragLeavingGroupId === n.id.toString(),
          nestingDepth,
          nodeCount: domainNodes.length,
          compactHandleMask: compactHandleMasks.get(n.id.toString()) ?? 0,
          // Lineage badge - show on the target node
          lineageBadge:
            lineageMode && lineageMode.nodeId === n.id.toString()
              ? { direction: lineageMode.direction, onExit: onExitLineageMode }
              : null,
        },
        selected: false, // Managed by RF internal state? No, controlled.
        // Hide nodes not in lineage when lineage mode is active, or unlinked nodes when hideUnlinked is enabled
        hidden: lineageVisibility
          ? !lineageVisibility.visibleNodeIds.has(n.id.toString())
          : hideUnlinked && !linkedNodeIds.has(n.id.toString()),
      }
    },
    [
      doc,
      domainNodes.length,
      nodeChildrenSet,
      nodeTypeById,
      nodeVisuals,
      compactHandleMasks,
      nodeMap,
      nestingDepthCache,
      appearanceConfig,
      onOpenDetails,
      addNeighborWrapper,
      addReferencedNeighbor,
      deleteNodeWrapper,
      handleStartLinkMode,
      handleLinkModeTap,
      linkMode,
      linkModeFirstNode,
      setNodeData,
      groupMode,
      groupModeNodes,
      dragTargetGroupId,
      dragLeavingGroupId,
      lineageVisibility,
      lineageMode,
      onExitLineageMode,
      linkedNodeIds,
      hideUnlinked,
      readOnly,
    ]
  )

  const largeGraph = isLargeGraph(domainNodes.length)

  const toRFEdge = useCallback(
    (e: DomainEdge): AppEdge => {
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
        animated: largeGraph ? false : (e.style?.animated ?? true),
        markerEnd,
        markerStart,
        style: {
          strokeDasharray: e.style?.dashed ? '6 4' : undefined,
          stroke: e.style?.color || 'var(--accent)',
          strokeWidth: e.style?.width,
        },
        data: {
          onDelete: readOnly ? undefined : removeEdge,
          onLabelChange: readOnly
            ? undefined
            : (id: string, label: string) => relabelEdge(id, label),
          onStyleChange: readOnly
            ? undefined
            : (id: string, style: NonNullable<DomainEdge['style']>) => restyleEdge(id, style),
          pathType: e.style?.type || 'default',
          arrowDirection,
          readOnly,
        },
      }
    },
    [largeGraph, readOnly, removeEdge, relabelEdge, restyleEdge]
  )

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

      const candidateNodes = orderedDomainNodes.map((n: DomainNode) => {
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

      return reconcileById(currentNodes, candidateNodes, areProjectedNodesEqual)
    })

    setRFEdges((currentEdges) => {
      // Similar logic for edges
      const uiStateMap = new Map(currentEdges.map((e) => [e.id, { selected: e.selected }]))

      const candidateEdges = domainEdges.map((e) => {
        const fresh = toRFEdge(e)
        const ui = uiStateMap.get(fresh.id)

        // Hide edges when either source or target node is hidden by lineage visibility
        const isHiddenByLineage = lineageVisibility
          ? !lineageVisibility.visibleNodeIds.has(e.source) ||
            !lineageVisibility.visibleNodeIds.has(e.target)
          : false

        // Also hide edges when hideUnlinked is enabled and nodes are not linked
        const isHiddenByUnlinked = hideUnlinked
          ? !linkedNodeIds.has(e.source) || !linkedNodeIds.has(e.target)
          : false

        const baseEdge = ui ? { ...fresh, selected: ui.selected } : fresh
        return { ...baseEdge, hidden: isHiddenByLineage || isHiddenByUnlinked }
      })

      return reconcileById(currentEdges, candidateEdges, areProjectedEdgesEqual)
    })
  }, [
    doc,
    domainEdges,
    orderedDomainNodes,
    toRFNode,
    toRFEdge,
    setRFNodes,
    setRFEdges,
    lineageVisibility,
    hideUnlinked,
    linkedNodeIds,
  ])
}
