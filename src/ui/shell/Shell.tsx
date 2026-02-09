import { NodeChange, useEdgesState, useNodesState, useReactFlow } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import '@xyflow/react/dist/style.css'

// New Domain Imports
import { GroupModeBanner, LinkModeBanner, PostGroupBanner } from './banners'
import { GraphCanvas } from './GraphCanvas'
import { STRESS_TEST_ENABLED } from '../../core/config'
import { TGraphDoc } from '../../core/graphSchema'
import { pluginRegistry } from '../../core/plugins'
import { applyThemeToDOM, getEffectiveTheme, getMermaidThemeConfig } from '../../core/themeUtils'
import { useUserPreferences, useUpdatePreferences } from '../../hooks/useUserPreferences'
import { Node as DomainNode } from '../../modules/diagram/domain/models/Node'
import { AppNode, AppEdge } from '../../types/reactflow'
import { FPSMonitor } from '../components/FPSMonitor'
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
import { useStressTest } from '../hooks/useStressTest'
import { MobileControlBar } from '../MobileControlBar'
import { NodeDetailsModal } from '../NodeDetailsModal'
import { QuickActionsFab } from '../QuickActionsFab'
import { DesktopPanelMode, RightPanel } from '../RightPanel'
import { TopMenu } from '../TopMenu'
import { TronAudioControls } from '../TronAudioControls'
import { TronBackground } from '../TronBackground'
import { isDAG } from '../utils/lineageUtils'

export function Shell() {
  const { fitView } = useReactFlow()

  // New Domain Hook
  const {
    doc,
    version,
    // nodes: domainNodes, // Unused
    addNode,
    addEdge,
    removeEdge,
    updateEdge,
    // moveNode: domainMoveNode, // Unused
    removeNode,
    removeNodes,
    // save: domainSave, // Unused
    undo,
    redo,
    jumpTo,
    updateNode,
    batchUpdateNodes,
    createGroupWithChildren,
    updateTitle,
    updateConfiguration,
    updateTheme,
    applyLayout,
    replaceDocument,
    purgeAndReset,
    // error, // Unused
    // isSaving, // Unused
    isLoading,
  } = useGraphDocument()

  // Stress Test Hook
  const { generateStressTestGraph } = useStressTest(replaceDocument)

  // User preferences from consolidated storage
  const userPrefs = useUserPreferences()
  const updatePrefs = useUpdatePreferences()

  // Derive showMinimap from preferences
  const showMinimap = userPrefs.showMinimap

  // Check for reduced motion preference (memoized)
  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  )

  const [showEventLog, setShowEventLog] = useState(false)
  const [activeNodeDetails, setActiveNodeDetails] = useState<DomainNode | null>(null)
  const [desktopPanelMode, setDesktopPanelMode] = useState<DesktopPanelMode>('quarter')
  // Note: isTopMenuOpen is currently always false but used by QuickActionsFab's hidden prop
  // TODO: Wire this to actual TopMenu open state if needed in future
  const isTopMenuOpen = false

  // Audio frequency data from TronAudioControls
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null)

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

  /**
   * INITIAL FIT VIEW AFTER LOADING
   *
   * When the graph loads (isLoading becomes false), we need to trigger fitView
   * to ensure the viewport shows all nodes.
   */
  const initialFitDoneRef = useRef(false)
  useEffect(() => {
    if (!isLoading && rfNodes.length > 0 && !initialFitDoneRef.current) {
      initialFitDoneRef.current = true
      setTimeout(() => {
        void fitView({ padding: 0.2, duration: 0 })
      }, 50)
    }
  }, [isLoading, rfNodes.length, fitView])

  // Handler Hooks
  const {
    handleAddNode,
    handleDeleteSelection,
    selectionCount,
    addNeighborWrapper,
    deleteNodeWrapper,
  } = useNodeHandlers({
    doc,
    addNode,
    removeNode,
    removeNodes,
    updateNode,
    addEdge,
    rfNodes,
  })

  // Re-declare handler hooks that depend on state just restored
  const { handleLayout } = useLayoutHandlers({
    doc,
    applyLayout,
    updateNode,
  })

  const { handleExportJSON, handleExportSnapshot, handlePluginExport } = useExportHandlers({
    doc,
    rfNodes,
    rfEdges,
  })

  const { handleImportJSON, handlePluginImport } = useImportHandlers({
    replaceDocument,
  })

  const { handleThemeChange, handleBackgroundChange } = useThemeHandlers({
    doc,
    updateTheme,
    updateConfiguration,
  })

  const {
    linkMode,
    linkModeFirstNode,
    handleStartLinkMode,
    handleLinkModeTap,
    handleToggleLinkMode,
    setLinkMode,
    setLinkModeFirstNode,
  } = useLinkModeHandlers({ addEdge })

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
    addNode,
    updateNode,
    batchUpdateNodes,
    createGroupWithChildren,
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
      addEdge(sorted[0].id, sorted[1].id)
    }
  }, [rfNodes, addEdge])

  // Auto-Resize Hook - handles resize during drag events
  const {
    resizeGroup,
    onNodeDrag: onAutoResizeDrag,
    onNodeDragStop: onAutoResizeDragStop,
  } = useGroupAutoResize({
    updateNode,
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
    updateNode,
    getRFNodes: () => rfNodes,
    resizeGroup, // Pass resizeGroup to trigger resize after reparenting
  })

  // Combined onNodeDrag handler
  const combinedOnNodeDrag = useCallback(
    (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => {
      const allowResize = onDragGroupingDrag(event, node, nodes)
      // Always auto-resize. The hook handles parentId checks.
      // If allowResize is explicitly false, it means we are escaping, so we pass that flag.
      const isEscaping = allowResize === false
      onAutoResizeDrag(event, node, nodes, isEscaping)
    },
    [onDragGroupingDrag, onAutoResizeDrag]
  )

  const combinedOnNodeDragStop = useCallback(
    (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => {
      const wasReparented = onDragGroupingStop(event, node, nodes)

      // If not reparented/detached, we must save the new position manually
      // strictly for the node that was dragged.
      if (!wasReparented) {
        updateNode(node.id, { position: node.position })
      }

      if (!wasReparented && onAutoResizeDragStop) {
        onAutoResizeDragStop(event, node, nodes)
      }
    },
    [onDragGroupingStop, onAutoResizeDragStop, updateNode]
  )

  // Keyboard shortcuts for undo/redo
  useKeyboardShortcuts({
    onUndo: () => void undo(),
    onRedo: () => void redo(),
    onCancelGroup: handleCancelGroupMode,
    groupMode,
  })

  // Preferences are now handled by useUserPreferences hook

  // Handle adding/editing node types
  const handleAddNodeType = useCallback(
    (t: {
      type: string
      label: string
      style: { bgColor: string; textColor: string }
      icon?: string
    }) => {
      const currentTypes = doc?.configuration?.nodeTypes || []
      const exists = currentTypes.find((ct) => ct.type === t.type)

      const newTypes = exists
        ? currentTypes.map((ct) => (ct.type === t.type ? t : ct))
        : [...currentTypes, t]

      updateConfiguration({ nodeTypes: newTypes })
    },
    [doc?.configuration?.nodeTypes, updateConfiguration]
  )

  // Handle deleting node types
  const handleDeleteNodeType = useCallback(
    (typeId: string) => {
      const currentTypes = doc?.configuration?.nodeTypes || []
      updateConfiguration({ nodeTypes: currentTypes.filter((t) => t.type !== typeId) })
    },
    [doc?.configuration?.nodeTypes, updateConfiguration]
  )

  // Apply theme
  const theme = doc?.theme
  const hasDoc = !!doc
  useEffect(() => {
    if (hasDoc) {
      const effectiveTheme = getEffectiveTheme(theme, userPrefs.theme)
      applyThemeToDOM(effectiveTheme)
    }
  }, [hasDoc, theme, userPrefs.theme])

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
    updateNode,
    updateEdge,
    removeEdge,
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
    hideUnlinked: userPrefs.hideUnlinked,
  })

  // --- Render ---

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      onNodesChangeRF(changes as NodeChange<AppNode>[])

      changes.forEach((change) => {
        if (change.type === 'remove') {
          removeNode(change.id)
        }
      })

      // Delegate auto-resizing to the hook (handles dimensions/position changes)
      // processNodeChanges(changes) // Moved to GroupNode component
    },
    [removeNode, onNodesChangeRF]
  )

  const handleTitleChange = useCallback(
    (t: string) => {
      updateTitle(t)
    },
    [updateTitle]
  )
  const handleEdgeChange = useCallback(
    (id: string, patch: unknown) => {
      updateEdge(id, patch as Partial<import('../../modules/diagram/domain/models/Edge').Edge>)
    },
    [updateEdge]
  )

  const handleConfigChange = (key: string, value: unknown) => {
    updateConfiguration({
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
    const success = await purgeAndReset()
    if (!success) {
      alert('Failed to clear diagrams')
      return
    }

    // Fit viewport to new content after a brief delay for render
    setTimeout(() => {
      void fitView({ duration: 300 })
    }, 100)
  }, [
    purgeAndReset,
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
            addEdge(linkModeFirstNode, node.id)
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
      addEdge,
      setLinkMode,
      setLinkModeFirstNode,
    ]
  )
  // ...

  if (!doc || isLoading) return <div className="loading">Loading Diagram...</div>

  return (
    <div className="app">
      <FPSMonitor />
      {/* Recovery Alert omitted for now - repo handles it */}

      {activeNodeDetails && (
        <NodeDetailsModal
          title={activeNodeDetails.label}
          content={activeNodeDetails.data.description || '*No description provided*'}
          onClose={() => setActiveNodeDetails(null)}
          mermaidTheme={
            doc?.configuration?.appearance?.mermaidTheme ||
            getMermaidThemeConfig(doc?.theme || 'light').theme
          }
          mermaidThemeVariables={
            doc?.configuration?.appearance?.mermaidThemeVariables ||
            getMermaidThemeConfig(doc?.theme || 'light').themeVariables
          }
          mermaidDarkMode={getMermaidThemeConfig(doc?.theme || 'light').darkMode}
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
          onUndo={() => void undo()}
          onRedo={() => void redo()}
          onPurge={() => void handlePurge()}
          onExportJSON={() => void handleExportJSON()}
          onExportSnapshot={() => void handleExportSnapshot()}
          onImportJSON={(file) => void handleImportJSON(file)}
          onShowHistory={() => setShowEventLog(true)}
          unsavedCount={doc.events.length}
          selectionCount={selectionCount}
          showMinimap={showMinimap}
          onToggleMinimap={() => updatePrefs({ showMinimap: !showMinimap })}
          availableTypes={doc.configuration?.nodeTypes || []}
          exportPlugins={pluginRegistry.getAllExportPlugins()}
          importPlugins={pluginRegistry.getAllImportPlugins()}
          onExport={(format) => void handlePluginExport(format)}
          onImport={(format, file) => void handlePluginImport(format, file)}
          theme={doc.theme}
          onThemeChange={handleThemeChange}
          background={doc.configuration?.appearance?.background || 'dots'}
          onBackgroundChange={handleBackgroundChange}
          // Mermaid theme is now synced with global theme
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
          onStressTest={STRESS_TEST_ENABLED ? () => void generateStressTestGraph(1000) : undefined}
          nodeCount={doc.nodes.length}
          hideUnlinked={userPrefs.hideUnlinked}
          onToggleHideUnlinked={() => updatePrefs({ hideUnlinked: !userPrefs.hideUnlinked })}
        />

        <div
          className={`canvas-container ${doc.theme === 'tron' || doc.theme === 'tron-music' ? 'tron-theme' : ''}`}
        >
          {(doc.theme === 'tron' || doc.theme === 'tron-music') && (
            <TronBackground
              particleCount={120}
              showScanline={true}
              showHorizonGlow={true}
              reducedMotion={prefersReducedMotion}
              frequencyData={doc.theme === 'tron-music' ? frequencyData : null}
            />
          )}
          {doc.theme === 'tron-music' && (
            <TronAudioControls
              audioSrc="/tron_theme_audio.mp3"
              onFrequencyData={setFrequencyData}
            />
          )}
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
        onNodeChange={updateNode}
        onEdgeChange={handleEdgeChange}
        panelMode={mobilePanelMode}
        onPanelModeChange={setMobilePanelMode}
        desktopPanelMode={desktopPanelMode}
        onDesktopPanelModeChange={setDesktopPanelMode}
        onAddType={handleAddNodeType}
        onDeleteType={handleDeleteNodeType}
        lineageMode={lineageMode}
        onShowLineage={setLineageMode}
        onExitLineage={handleExitLineageMode}
        onOpenDetails={onOpenDetails}
      />

      {showEventLog && doc && (
        <EventLogViewer
          events={doc.events}
          currentIndex={doc.cursor}
          onClose={() => setShowEventLog(false)}
          onRestore={jumpTo}
        />
      )}
    </div>
  )
}
