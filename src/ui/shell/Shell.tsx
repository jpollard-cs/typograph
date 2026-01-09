import { NodeChange, useEdgesState, useNodesState, useReactFlow } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import '@xyflow/react/dist/style.css'

// New Domain Imports
import { GroupModeBanner, LinkModeBanner, PostGroupBanner } from './banners'
import { GraphCanvas } from './GraphCanvas'
import { TGraphDoc } from '../../core/graphSchema'
import { pluginRegistry } from '../../core/plugins'
import { applyThemeToDOM, getEffectiveTheme } from '../../core/themeUtils'
import { Node as DomainNode } from '../../modules/diagram/domain/models/Node'
import { AppNode, AppEdge } from '../../types/reactflow'
import { EventLogViewer } from '../EventLogViewer'
import { useDragGrouping } from '../handlers/useDragGrouping'
import { useExportHandlers } from '../handlers/useExportHandlers'
import { useGroupModeHandlers } from '../handlers/useGroupModeHandlers'
import { useImportHandlers } from '../handlers/useImportHandlers'
import { useLayoutHandlers } from '../handlers/useLayoutHandlers'
import { useLinkModeHandlers } from '../handlers/useLinkModeHandlers'
import { useNodeHandlers } from '../handlers/useNodeHandlers'
import { useThemeHandlers } from '../handlers/useThemeHandlers'
import { useGraphDocument } from '../hooks/useGraphDocument'
import { useGraphSync } from '../hooks/useGraphSync'
import { useGroupAutoResize } from '../hooks/useGroupAutoResize'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { MobileControlBar } from '../MobileControlBar'
import { NodeDetailsModal } from '../NodeDetailsModal'
import { QuickActionsFab } from '../QuickActionsFab'
import { DesktopPanelMode, RightPanel } from '../RightPanel'
import { TopMenu } from '../TopMenu'
import { isDAG } from '../utils/lineageUtils'

export function Shell() {
  const { fitView } = useReactFlow()

  // New Domain Hook
  const {
    doc,
    version,
    // nodes: domainNodes, // Unused
    addNode: domainAddNode,
    addEdge: domainAddEdge,
    removeEdge: domainRemoveEdge,
    updateEdge: domainUpdateEdge,
    // moveNode: domainMoveNode, // Unused
    removeNode: domainRemoveNode,
    removeNodes: domainRemoveNodes,
    // save: domainSave, // Unused
    undo: domainUndo,
    redo: domainRedo,
    jumpTo: domainJumpTo,
    updateNode: domainUpdateNode,
    updateConfiguration: domainUpdateConfiguration,
    updateTheme: domainUpdateTheme,
    applyLayout: domainApplyLayout,
    replaceDocument: domainReplaceDocument,
    purgeAndReset: domainPurgeAndReset,
    // error, // Unused
    // isSaving, // Unused
    isLoading,
  } = useGraphDocument()

  // Local UI State
  const [showMinimap, setShowMinimap] = useState<boolean>(
    () => localStorage.getItem('diagram-manager.showMinimap') !== 'false'
  )
  const [showEventLog, setShowEventLog] = useState(false)
  const [activeNodeDetails, setActiveNodeDetails] = useState<DomainNode | null>(null)
  const [desktopPanelMode, setDesktopPanelMode] = useState<DesktopPanelMode>('quarter')
  // Note: isTopMenuOpen is currently always false but used by QuickActionsFab's hidden prop
  // TODO: Wire this to actual TopMenu open state if needed in future
  const isTopMenuOpen = false

  // Lineage mode state - for viewing node ancestry/descendants
  const [lineageMode, setLineageMode] = useState<{
    nodeId: string
    direction: 'upstream' | 'downstream'
  } | null>(null)

  const handleExitLineageMode = useCallback(() => {
    setLineageMode(null)
  }, [])

  // Check if graph is DAG - used to auto-exit lineage mode on cycle
  const graphIsDAG = useMemo(() => {
    if (!doc) return true
    const edges = doc.edges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      arrowDirection: e.style?.arrowDirection,
    }))
    return isDAG(edges)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version triggers recompute on edge changes
  }, [doc, version])

  // Auto-exit lineage mode if graph becomes cyclic
  useEffect(() => {
    if (lineageMode && !graphIsDAG) {
      setLineageMode(null)
    }
  }, [graphIsDAG, lineageMode])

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

  const { handleLayout } = useLayoutHandlers({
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

  const [showPostGroupBanner, setShowPostGroupBanner] = useState(false)
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cleanup banner timer on unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current)
      }
    }
  }, [])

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
        void handleLayout()
      } else {
        // Show banner
        setShowPostGroupBanner(true)
        // Auto-hide after 8 seconds - store timer ID for cleanup
        bannerTimerRef.current = setTimeout(() => setShowPostGroupBanner(false), 8000)
      }
    },
  })

  // Wrapper handlers for mutual exclusivity - only one mode can be active at a time
  const handleToggleLinkModeExclusive = useCallback(() => {
    if (!linkMode) {
      // Entering link mode - exit group mode if active
      handleCancelGroupMode()
    }
    handleToggleLinkMode()
  }, [linkMode, handleToggleLinkMode, handleCancelGroupMode])

  const handleToggleGroupModeExclusive = useCallback(() => {
    if (!groupMode) {
      // Entering group mode - exit link mode if active
      setLinkMode(false)
      setLinkModeFirstNode(null)
    }
    handleToggleGroupMode()
  }, [groupMode, handleToggleGroupMode, setLinkMode, setLinkModeFirstNode])

  // Direct connect handler - connects 2 selected nodes without entering link mode
  const handleConnectSelected = useCallback(() => {
    const selectedNodes = rfNodes.filter((n) => n.selected)
    if (selectedNodes.length === 2) {
      // Use leftmost node as source for consistent directionality
      const sorted = [...selectedNodes].sort((a, b) => a.position.x - b.position.x)
      domainAddEdge(sorted[0].id, sorted[1].id)
    }
  }, [rfNodes, domainAddEdge])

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
    (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => {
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
    (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => {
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

  // Keyboard shortcuts for undo/redo
  useKeyboardShortcuts({
    onUndo: () => void domainUndo(),
    onRedo: () => void domainRedo(),
    onCancelGroup: handleCancelGroupMode,
    groupMode,
  })

  useEffect(() => {
    localStorage.setItem('diagram-manager.showMinimap', String(showMinimap))
  }, [showMinimap])

  // Apply theme
  // Apply theme
  // Apply theme
  const theme = doc?.theme
  const hasDoc = !!doc
  useEffect(() => {
    if (hasDoc) {
      const effectiveTheme = getEffectiveTheme(theme)
      applyThemeToDOM(effectiveTheme)
    }
  }, [hasDoc, theme])

  const onOpenDetails = useCallback(
    (nodeId: string) => {
      const node = doc?.nodes.find((n) => n.id.toString() === nodeId)
      if (node) setActiveNodeDetails(node)
    },
    [doc]
  )

  // Use the sync hook
  useGraphSync({
    doc: doc || undefined,
    version,
    setRFNodes,
    setRFEdges,
    domainUpdateNode,
    domainUpdateEdge,
    domainRemoveEdge,
    onOpenDetails,
    addNeighborWrapper,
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
    onExitLineageMode: handleExitLineageMode,
  })

  // --- Render ---

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      onNodesChangeRF(changes as NodeChange<AppNode>[])

      changes.forEach((change) => {
        if (change.type === 'remove') {
          domainRemoveNode(change.id)
        }
      })

      // Delegate auto-resizing to the hook (handles dimensions/position changes)
      // processNodeChanges(changes) // Moved to GroupNode component
    },
    [domainRemoveNode, onNodesChangeRF]
  )

  const handleTitleChange = useCallback((_t: string) => {
    /* setDoc(d => ({ ...d, title: t })) */
  }, [])
  const handleEdgeChange = useCallback(
    (id: string, patch: unknown) => {
      domainUpdateEdge(
        id,
        patch as Partial<import('../../modules/diagram/domain/models/Edge').Edge>
      )
    },
    [domainUpdateEdge]
  )

  const handleConfigChange = (key: string, value: unknown) => {
    domainUpdateConfiguration({
      layout: {
        ...(doc?.configuration?.layout || {}),
        [key]: value,
      },
    })
  }

  const handlePurge = useCallback(async () => {
    if (!confirm('This will delete all your diagrams. Are you sure?')) return

    // Reset all active modes
    setLineageMode(null)
    setLinkMode(false)
    setLinkModeFirstNode(null)
    handleCancelGroupMode()
    setShowPostGroupBanner(false)

    // Clear any selections before purge
    setRFNodes((nodes) => nodes.map((n) => ({ ...n, selected: false })))
    setRFEdges((edges) => edges.map((e) => ({ ...e, selected: false })))

    // Use domain layer to purge and reset
    const success = await domainPurgeAndReset()
    if (!success) {
      alert('Failed to clear diagrams')
      return
    }

    // Fit viewport to new content after a brief delay for render
    setTimeout(() => fitView({ duration: 300 }), 100)
  }, [
    domainPurgeAndReset,
    setLinkMode,
    setLinkModeFirstNode,
    handleCancelGroupMode,
    setRFNodes,
    setRFEdges,
    fitView,
  ])

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: AppNode) => {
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
    },
    [
      linkMode,
      linkModeFirstNode,
      groupMode,
      handleGroupModeTap,
      domainAddEdge,
      setLinkMode,
      setLinkModeFirstNode,
    ]
  )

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
          onLayout={() => void handleLayout()}
          onFit={() => void fitView({ padding: 0.2 })}
          onAddNode={handleAddNode}
          onDelete={handleDeleteSelection}
          onConnect={handleConnectSelected}
          onGroup={handleToggleGroupModeExclusive}
          onUndo={() => void domainUndo()}
          onRedo={() => void domainRedo()}
          onPurge={() => void handlePurge()}
          onExportJSON={() => void handleExportJSON()}
          onExportSnapshot={() => void handleExportSnapshot()}
          onImportJSON={(file) => void handleImportJSON(file)}
          onShowHistory={() => setShowEventLog(true)}
          unsavedCount={doc.events.length}
          selectionCount={selectionCount}
          showMinimap={showMinimap}
          onToggleMinimap={() => setShowMinimap((s) => !s)}
          availableTypes={doc.configuration?.nodeTypes || []}
          exportPlugins={pluginRegistry.getAllExportPlugins()}
          importPlugins={pluginRegistry.getAllImportPlugins()}
          onExport={(format) => void handlePluginExport(format)}
          onImport={(format, file) => void handlePluginImport(format, file)}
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
          <GraphCanvas
            nodes={rfNodes}
            edges={rfEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChangeRF}
            onNodeDragStart={onNodeDragStart}
            onNodeDrag={combinedOnNodeDrag}
            onNodeDragStop={combinedOnNodeDragStop}
            onNodeClick={onNodeClick}
            showMinimap={showMinimap}
            background={doc.configuration?.appearance?.background || 'dots'}
          />
        </div>
      </div>

      {/* Desktop QuickActionsFab - hidden on mobile */}
      <div className="desktop-fab-wrapper">
        <QuickActionsFab
          nodeTypes={doc.configuration?.nodeTypes || []}
          onAddNode={handleAddNode}
          onDeleteSelected={handleDeleteSelection}
          onConnect={handleToggleLinkModeExclusive}
          onConnectSelected={handleConnectSelected}
          linkMode={linkMode}
          onLinkModeChange={setLinkMode}
          linkModeSelectionCount={linkModeFirstNode ? 1 : 0}
          selectionCount={selectionCount}
          hidden={isTopMenuOpen}
          groupMode={groupMode}
          onGroupModeChange={handleToggleGroupModeExclusive}
          groupModeSelectionCount={groupModeNodes.size}
          onConfirmGroup={handleConfirmGroup}
        />
      </div>

      {/* Mobile link mode banner - shows on mobile when desktop FAB is hidden */}
      {linkMode && (
        <LinkModeBanner
          linkModeFirstNode={linkModeFirstNode}
          onExit={() => {
            setLinkMode(false)
            setLinkModeFirstNode(null)
          }}
        />
      )}

      {/* Post-Group Creation Banner */}
      {showPostGroupBanner && (
        <PostGroupBanner
          onApplyLayout={() => void handleLayout()}
          onDismiss={() => setShowPostGroupBanner(false)}
        />
      )}

      {/* Mobile group mode banner - shows on mobile when desktop FAB is hidden */}
      {groupMode && (
        <GroupModeBanner
          groupModeNodesCount={groupModeNodes.size}
          onCancel={handleCancelGroupMode}
          onConfirm={handleConfirmGroup}
        />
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
        onConnect={handleToggleLinkModeExclusive}
        groupMode={groupMode}
        onGroup={handleToggleGroupModeExclusive}
      />

      <RightPanel
        doc={doc as unknown as TGraphDoc} // Temporary cast until strict typing match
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
        lineageMode={lineageMode}
        onShowLineage={setLineageMode}
        onExitLineage={handleExitLineageMode}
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
