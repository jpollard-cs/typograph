import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react'
import { useState, useCallback, useEffect, useMemo } from 'react'

import '@xyflow/react/dist/style.css'

// New Domain Imports
import { EventLogViewer } from './EventLogViewer'
import { useDragGrouping } from './handlers/useDragGrouping'
import { useExportHandlers } from './handlers/useExportHandlers'
import { useGroupModeHandlers } from './handlers/useGroupModeHandlers'
import { useImportHandlers } from './handlers/useImportHandlers'
import { useLayoutHandlers } from './handlers/useLayoutHandlers'
import { useLinkModeHandlers } from './handlers/useLinkModeHandlers'
import { useNodeHandlers } from './handlers/useNodeHandlers'
import { useThemeHandlers } from './handlers/useThemeHandlers'
import { useGraphDocument } from './hooks/useGraphDocument'
import { useGroupAutoResize } from './hooks/useGroupAutoResize'
import { LandingPage } from './LandingPage'
import { MobileControlBar } from './MobileControlBar'
import { NodeDetailsModal } from './NodeDetailsModal'
import { QuickActionsFab } from './QuickActionsFab'
import { RightPanel } from './RightPanel'
import { TopMenu } from './TopMenu'
import { pluginRegistry } from '../core/plugins'
import { applyThemeToDOM, getEffectiveTheme, getBackgroundConfig } from '../core/themeUtils'
import { SmartEdge } from '../edges/SmartEdge'
import { Edge as DomainEdge } from '../modules/diagram/domain/models/Edge'
import { Node as DomainNode } from '../modules/diagram/domain/models/Node'
import { BoxNode } from '../nodes/BoxNode'
import { GroupNode } from '../nodes/GroupNode'

// Handler Hooks

import type { DesktopPanelMode } from './RightPanel'
import type { AppNode, AppEdge } from '../types/reactflow'

const NODE_TYPES = { box: BoxNode, group: GroupNode }
const EDGE_TYPES = { smart: SmartEdge }

export default function App() {
  const hasSavedDoc = !!localStorage.getItem('diagram-manager.doc')
  const isLocal =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const forceLanding = new URLSearchParams(window.location.search).get('landing') === 'true'

  console.log('App init:', { hasSavedDoc, isLocal, forceLanding, search: window.location.search })

  const [showLanding, setShowLanding] = useState((!hasSavedDoc && !isLocal) || forceLanding)

  if (showLanding) {
    return <LandingPage onLaunch={() => setShowLanding(false)} />
  }

  return (
    <ReactFlowProvider>
      <Shell />
    </ReactFlowProvider>
  )
}

function Shell() {
  const { fitView } = useReactFlow()

  // New Domain Hook
  const {
    doc,
    version,
    nodes: domainNodes,
    addNode: domainAddNode,
    addEdge: domainAddEdge,
    removeEdge: domainRemoveEdge,
    updateEdge: domainUpdateEdge,
    moveNode: domainMoveNode,
    removeNode: domainRemoveNode,
    removeNodes: domainRemoveNodes,
    save: domainSave,
    undo: domainUndo,
    redo: domainRedo,
    jumpTo: domainJumpTo,
    updateNode: domainUpdateNode,
    updateConfiguration: domainUpdateConfiguration,
    updateTheme: domainUpdateTheme,
    applyLayout: domainApplyLayout,
    replaceDocument: domainReplaceDocument,
    purgeAndReset: domainPurgeAndReset,
    error,
    isSaving,
    isLoading,
  } = useGraphDocument()

  // Local UI State
  const [showMinimap, setShowMinimap] = useState<boolean>(
    () => localStorage.getItem('diagram-manager.showMinimap') !== 'false'
  )
  const [showEventLog, setShowEventLog] = useState(false)
  const [activeNodeDetails, setActiveNodeDetails] = useState<DomainNode | null>(null)
  const [desktopPanelMode, setDesktopPanelMode] = useState<DesktopPanelMode>('quarter')
  const [isTopMenuOpen, setIsTopMenuOpen] = useState(false)

  const [mobilePanelMode, setMobilePanelMode] = useState<'hidden' | 'half' | 'full'>('hidden')

  const [rfNodes, setRFNodes, onNodesChangeRF] = useNodesState<AppNode>([])
  const [rfEdges, setRFEdges, onEdgesChangeRF] = useEdgesState<AppEdge>([])

  // Handler Hooks
  const {
    handleAddNode,
    handleDeleteSelection,
    selectionCount,
    addNeighborWrapper,
    deleteNodeWrapper,
  } = useNodeHandlers({
    doc,
    domainAddNode,
    domainRemoveNode,
    domainRemoveNodes,
    domainAddEdge,
    rfNodes,
  })

  const { handleLayout, handleFitView } = useLayoutHandlers({
    doc,
    domainApplyLayout,
    domainUpdateNode,
  })

  const { handleExportJSON, handleExportSnapshot, handlePluginExport } = useExportHandlers({
    doc,
    rfNodes,
    rfEdges,
  })

  const { handleImportJSON, handlePluginImport } = useImportHandlers({
    domainReplaceDocument,
  })

  const { handleThemeChange, handleBackgroundChange, handleMermaidThemeChange } = useThemeHandlers({
    doc,
    domainUpdateTheme,
    domainUpdateConfiguration,
  })

  const {
    linkMode,
    linkModeFirstNode,
    handleStartLinkMode,
    handleLinkModeTap,
    handleToggleLinkMode,
    setLinkMode,
    setLinkModeFirstNode,
  } = useLinkModeHandlers({ domainAddEdge })

  // Group mode handlers - for creating subgraphs via node selection
  const {
    groupMode,
    groupModeNodes,
    handleToggleGroupMode,
    handleGroupModeTap,
    handleConfirmGroup,
    handleCancelGroupMode,
  } = useGroupModeHandlers({
    domainAddNode,
    domainUpdateNode,
    getRFNodes: () => rfNodes,
    onGroupCreated: () => {
      // Check if auto-layout is enabled
      const autoLayout = doc?.configuration?.layout?.autoLayoutOnGroup

      if (autoLayout) {
        // Apply layout immediately
        handleLayout()
      } else {
        // Show banner
        setShowPostGroupBanner(true)
        // Auto-hide after 5 seconds to not be annoying
        setTimeout(() => setShowPostGroupBanner(false), 8000)
      }
    },
  })

  // Auto-Resize Hook - handles resize during drag events
  const {
    resizeGroup,
    onNodeDrag: onAutoResizeDrag,
    onNodeDragStop: onAutoResizeDragStop,
  } = useGroupAutoResize({
    domainUpdateNode,
    getRFNodes: () => rfNodes,
    nodes: rfNodes,
  })

  // Drag-to-Group Hooks
  const {
    dragTargetGroupId,
    dragLeavingGroupId,
    onNodeDragStart,
    onNodeDrag: onDragGroupingDrag,
    onNodeDragStop: onDragGroupingStop,
  } = useDragGrouping({
    domainUpdateNode,
    getRFNodes: () => rfNodes,
    resizeGroup, // Pass resizeGroup to trigger resize after reparenting
  })

  // Combined onNodeDrag handler
  const combinedOnNodeDrag = useCallback(
    (event: React.MouseEvent, node: any, nodes: any[]) => {
      const allowResize = onDragGroupingDrag(event, node, nodes)
      // Only auto-resize if explicitly permitted (true)
      // undefined = skip (node uninitialized), false = detaching
      if (allowResize === true) {
        onAutoResizeDrag(event, node, nodes)
      }
    },
    [onDragGroupingDrag, onAutoResizeDrag]
  )

  const combinedOnNodeDragStop = useCallback(
    (event: React.MouseEvent, node: any, nodes: any[]) => {
      const wasReparented = onDragGroupingStop(event, node, nodes)

      // If not reparented/detached, we must save the new position manually
      // strictly for the node that was dragged.
      if (!wasReparented) {
        domainUpdateNode(node.id, { position: node.position })
      }

      if (!wasReparented && onAutoResizeDragStop) {
        onAutoResizeDragStop(event, node, nodes)
      }
    },
    [onDragGroupingStop, onAutoResizeDragStop, domainUpdateNode]
  )

  const [showPostGroupBanner, setShowPostGroupBanner] = useState(false)

  // Keyboard shortcuts for undo/redo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip if user is typing in an input/textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return
      }

      // Undo: Ctrl/Cmd + Z
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        domainUndo()
      }
      // Redo: Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault()
        domainRedo()
      }
      // Escape to cancel group mode
      if (e.key === 'Escape' && groupMode) {
        handleCancelGroupMode()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [domainUndo, domainRedo, groupMode, handleCancelGroupMode])

  useEffect(() => {
    localStorage.setItem('diagram-manager.showMinimap', String(showMinimap))
  }, [showMinimap])

  // Apply theme
  useEffect(() => {
    if (doc) {
      const effectiveTheme = getEffectiveTheme(doc.theme)
      applyThemeToDOM(effectiveTheme)
    }
  }, [doc?.theme])

  // Map Domain Entities to ReactFlow
  // Extract appearance config to stable values
  const appearanceConfig = useMemo(
    () => ({
      mermaidTheme: doc?.configuration?.appearance?.mermaidTheme || 'default',
      mermaidThemeVariables: doc?.configuration?.appearance?.mermaidThemeVariables,
    }),
    [
      doc?.configuration?.appearance?.mermaidTheme,
      doc?.configuration?.appearance?.mermaidThemeVariables,
    ]
  )

  const onOpenDetails = useCallback(
    (nodeId: string) => {
      const node = doc?.nodes.find((n) => n.id.toString() === nodeId)
      if (node) setActiveNodeDetails(node)
    },
    [doc]
  )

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

      if (isGroupNode) {
        // console.log(`[App] Node ${n.label || n.id} (Group) depth=${nestingDepth}`)
      }

      // Clear orphaned parentId if parent doesn't exist
      // This prevents ReactFlow \"Parent node not found\" errors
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
          bgColor: n.data.bgColor ?? typeDef?.style?.bgColor,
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
          mermaidTheme: appearanceConfig.mermaidTheme,
          mermaidThemeVariables: appearanceConfig.mermaidThemeVariables,
          // Handlers
          addNeighbor: addNeighborWrapper,
          onDeleteNode: deleteNodeWrapper,
          onStartLinkMode: handleStartLinkMode,
          onLinkModeTap: handleLinkModeTap,
          linkMode: linkMode,
          isLinkModeFirstNode: linkMode && linkModeFirstNode === n.id.toString(),
          onResize: (width: number, height: number) => {
            domainUpdateNode(n.id.toString(), { data: { width, height } })
          },
          // Phase 2: Group Mode Visual Feedback
          isGroupSelected: groupMode && groupModeNodes.has(n.id.toString()),
          // Drag-to-Group Feedback
          isDragTarget: dragTargetGroupId === n.id.toString(),
          isDragLeaving: dragLeavingGroupId === n.id.toString(),
          nestingDepth,
        },
        selected: false, // Managed by RF internal state? No, controlled.
      }
    },
    [
      doc,
      appearanceConfig,
      onOpenDetails,
      addNeighborWrapper,
      deleteNodeWrapper,
      handleStartLinkMode,
      handleLinkModeTap,
      linkMode,
      linkModeFirstNode,
      domainUpdateNode,
      groupMode,
      groupModeNodes,
      dragTargetGroupId,
      dragLeavingGroupId,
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
          onDelete: domainRemoveEdge,
          onLabelChange: (id: string, label: string) => domainUpdateEdge(id, { label }),
          onStyleChange: (id: string, style: Record<string, unknown>) =>
            domainUpdateEdge(id, { style: style as any }),
          pathType: e.style?.type || 'default',
          arrowDirection,
        },
      }
    },
    [domainRemoveEdge, domainUpdateEdge]
  )

  // Sync Domain -> RF
  // We depend on doc for initial load, and version for mutations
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

      return result.map((n) => {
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

            // For groups, ALWAYS use fresh style (contains width/height from domain)
            // For other nodes, preserve UI style to avoid flicker
            style: fresh.type === 'group' ? fresh.style : ui.style || fresh.style,
          }
        }
        return fresh
      })
    })

    setRFEdges((currentEdges) => {
      const uiStateMap = new Map(currentEdges.map((e: any) => [e.id, { selected: e.selected }]))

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

  // --- Render ---

  const onNodesChange = useCallback(
    (changes: any[]) => {
      onNodesChangeRF(changes)

      changes.forEach((change) => {
        if (change.type === 'remove') {
          domainRemoveNode(change.id)
        }
      })

      // Delegate auto-resizing to the hook (handles dimensions/position changes)
      // processNodeChanges(changes) // Moved to GroupNode component
    },
    [domainRemoveNode, onNodesChangeRF, doc, rfNodes, domainUpdateNode]
  )

  const handleTitleChange = useCallback((t: string) => {
    /* setDoc(d => ({ ...d, title: t })) */
  }, [])
  const handleEdgeChange = useCallback(
    (id: string, patch: any) => {
      domainUpdateEdge(id, patch)
    },
    [domainUpdateEdge]
  )

  const handleConfigChange = (key: string, value: any) => {
    domainUpdateConfiguration({
      layout: {
        ...(doc?.configuration?.layout || {}),
        [key]: value,
      },
    })
  }

  const handlePurge = useCallback(async () => {
    if (!confirm('This will delete all your diagrams. Are you sure?')) return

    // Use domain layer to purge and reset
    const success = await domainPurgeAndReset()
    if (!success) {
      alert('Failed to clear diagrams')
    }
  }, [domainPurgeAndReset])

  if (!doc || isLoading) return <div className="loading">Loading Diagram...</div>

  return (
    <div className="app">
      {/* Recovery Alert omitted for now - repo handles it */}

      {activeNodeDetails && (
        <NodeDetailsModal
          title={activeNodeDetails.label}
          content={activeNodeDetails.data.description || '*No description provided*'}
          onClose={() => setActiveNodeDetails(null)}
          mermaidTheme={doc?.configuration?.appearance?.mermaidTheme || 'default'}
          mermaidThemeVariables={doc?.configuration?.appearance?.mermaidThemeVariables}
        />
      )}

      <div className="main-content">
        <TopMenu
          onLayout={handleLayout}
          onFit={() => fitView({ padding: 0.2 })}
          onAddNode={handleAddNode}
          onDelete={handleDeleteSelection}
          onConnect={handleToggleLinkMode}
          onGroup={handleToggleGroupMode}
          onUndo={domainUndo}
          onRedo={domainRedo}
          onPurge={handlePurge}
          onExportJSON={handleExportJSON}
          onExportSnapshot={handleExportSnapshot}
          onImportJSON={handleImportJSON}
          onShowHistory={() => setShowEventLog(true)}
          unsavedCount={doc.events.length}
          selectionCount={selectionCount}
          showMinimap={showMinimap}
          onToggleMinimap={() => setShowMinimap((s) => !s)}
          availableTypes={doc.configuration?.nodeTypes || []}
          exportPlugins={pluginRegistry.getAllExportPlugins()}
          importPlugins={pluginRegistry.getAllImportPlugins()}
          onExport={handlePluginExport}
          onImport={handlePluginImport}
          theme={doc.theme}
          onThemeChange={handleThemeChange}
          background={doc.configuration?.appearance?.background || 'dots'}
          onBackgroundChange={handleBackgroundChange}
          mermaidTheme={doc.configuration?.appearance?.mermaidTheme || 'default'}
          onMermaidThemeChange={handleMermaidThemeChange}
          layoutAlgorithm={doc.configuration?.layout?.algorithm || 'layered'}
          onLayoutAlgorithmChange={(algo) => handleConfigChange('algorithm', algo)}
          layoutDirection={doc.configuration?.layout?.direction || 'DOWN'}
          onLayoutDirectionChange={(dir) => handleConfigChange('direction', dir)}
          edgeRouting={doc.configuration?.layout?.edgeRouting || 'ORTHOGONAL'}
          onEdgeRoutingChange={(routing) => handleConfigChange('edgeRouting', routing)}
          nodeSpacing={doc.configuration?.layout?.nodeSpacing || 80}
          onNodeSpacingChange={(s) => handleConfigChange('nodeSpacing', s)}
          layerSpacing={doc.configuration?.layout?.layerSpacing || 100}
          onLayerSpacingChange={(s) => handleConfigChange('layerSpacing', s)}
          autoLayoutOnGroup={doc.configuration?.layout?.autoLayoutOnGroup || false}
          onAutoLayoutOnGroupChange={(e) => handleConfigChange('autoLayoutOnGroup', e)}
        />

        <div className="canvas-container">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChangeRF}
            onNodeDragStart={onNodeDragStart}
            onNodeDrag={combinedOnNodeDrag}
            onNodeDragStop={combinedOnNodeDragStop}
            onNodeClick={(_, node) => {
              if (linkMode) {
                if (!linkModeFirstNode) {
                  setLinkModeFirstNode(node.id)
                } else {
                  if (node.id !== linkModeFirstNode) {
                    domainAddEdge(linkModeFirstNode, node.id)
                  }
                  setLinkMode(false)
                  setLinkModeFirstNode(null)
                }
              } else if (groupMode) {
                // Group mode: toggle node in selection
                handleGroupModeTap(node.id)
              } else {
                // Normal selection handled by RF
              }
            }}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            defaultEdgeOptions={{
              animated: true,
              type: 'smart',
              markerEnd: {
                type: MarkerType.ArrowClosed,
              },
            }}
            minZoom={0.1}
            maxZoom={4}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              {...getBackgroundConfig(doc.configuration?.appearance?.background || 'dots')}
            />
            <Controls />
            {showMinimap && <MiniMap pannable zoomable />}
          </ReactFlow>
        </div>
      </div>

      {/* Desktop QuickActionsFab - hidden on mobile */}
      <div className="desktop-fab-wrapper">
        <QuickActionsFab
          nodeTypes={doc.configuration?.nodeTypes || []}
          onAddNode={handleAddNode}
          onDeleteSelected={handleDeleteSelection}
          onConnect={handleToggleLinkMode}
          linkMode={linkMode}
          onLinkModeChange={setLinkMode}
          linkModeSelectionCount={linkModeFirstNode ? 1 : 0}
          selectionCount={selectionCount}
          hidden={isTopMenuOpen}
          groupMode={groupMode}
          onGroupModeChange={handleToggleGroupMode}
          groupModeSelectionCount={groupModeNodes.size}
          onConfirmGroup={handleConfirmGroup}
        />
      </div>

      {/* Mobile link mode banner - shows on mobile when desktop FAB is hidden */}
      {linkMode && (
        <div className="mobile-link-mode-banner">
          <div
            className="mobile-link-mode-badge"
            onClick={() => {
              setLinkMode(false)
              setLinkModeFirstNode(null)
            }}
            title="Tap to exit link mode"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            <span className="mobile-link-mode-text">
              {linkModeFirstNode ? '1/2 - Tap target node' : 'Link Mode - Tap 2 nodes'}
            </span>
          </div>
        </div>
      )}

      {/* Post-Group Creation Banner */}
      {showPostGroupBanner && (
        <div className="post-group-banner">
          <div className="post-group-content">
            <span className="post-group-icon">✅</span>
            <span className="post-group-text">Group created</span>
            <button
              className="post-group-action"
              onClick={() => {
                handleLayout()
                setShowPostGroupBanner(false)
              }}
            >
              Apply Layout
            </button>
            <button className="post-group-close" onClick={() => setShowPostGroupBanner(false)}>
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Mobile group mode banner - shows on mobile when desktop FAB is hidden */}
      {groupMode && (
        <div className="mobile-group-mode-banner">
          <div
            className="mobile-group-mode-badge"
            onClick={handleCancelGroupMode}
            title="Tap to exit group mode"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span className="mobile-group-mode-text">
              {groupModeNodes.size < 2
                ? `Group Mode - Select ${2 - groupModeNodes.size} more`
                : `${groupModeNodes.size} selected`}
            </span>
          </div>
          {groupModeNodes.size >= 2 && (
            <button className="mobile-group-confirm-btn" onClick={handleConfirmGroup}>
              ✓ Create Group
            </button>
          )}
        </div>
      )}

      {/* Mobile-only unified control bar */}
      <MobileControlBar
        nodeTypes={doc.configuration?.nodeTypes || []}
        onAddNode={handleAddNode}
        onDeleteSelected={handleDeleteSelection}
        selectionCount={selectionCount}
        panelMode={mobilePanelMode}
        onPanelModeChange={setMobilePanelMode}
        linkMode={linkMode}
        onConnect={handleToggleLinkMode}
        groupMode={groupMode}
        onGroup={handleToggleGroupMode}
      />

      <RightPanel
        doc={doc as any} // Temporary cast until strict typing match
        domainDoc={doc}
        version={version}
        onTitleChange={handleTitleChange}
        nodes={rfNodes}
        edges={rfEdges}
        onNodeChange={domainUpdateNode}
        onEdgeChange={handleEdgeChange}
        panelMode={mobilePanelMode}
        onPanelModeChange={setMobilePanelMode}
        desktopPanelMode={desktopPanelMode}
        onDesktopPanelModeChange={setDesktopPanelMode}
        onAddType={() => {}}
        onDeleteType={() => {}}
      />

      {showEventLog && doc && (
        <EventLogViewer
          events={doc.events}
          currentIndex={doc.cursor}
          onClose={() => setShowEventLog(false)}
          onRestore={domainJumpTo}
        />
      )}
    </div>
  )
}
