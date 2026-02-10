import { NodeChange, useEdgesState, useNodesState, useReactFlow } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import '@xyflow/react/dist/style.css'

// New Domain Imports
import { GroupModeBanner, LinkModeBanner, PostGroupBanner } from './banners'
import { GraphCanvas } from './GraphCanvas'
import { STRESS_TEST_ENABLED } from '../../core/config'
import { TGraphDoc } from '../../core/graphSchema'
import { cryptoRandomId } from '../../core/history'
import { pluginRegistry } from '../../core/plugins'
import {
  applyThemeToDOM,
  getEffectiveTheme,
  resolveMermaidAppearanceConfig,
} from '../../core/themeUtils'
import { useUserPreferences, useUpdatePreferences } from '../../hooks/useUserPreferences'
import { documentRegistry } from '../../modules/diagram/application/services/DocumentRegistryService'
import { Node as DomainNode } from '../../modules/diagram/domain/models/Node'
import { preferencesService } from '../../services/preferences'
import { AppNode, AppEdge } from '../../types/reactflow'
import { FPSMonitor } from '../components/FPSMonitor'
import { DocumentManagerModal } from '../DocumentManagerModal'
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
import { findConnectedNodePosition, findOpenPositionNearPoint } from '../utils/nodePlacement'

export function Shell() {
  const { fitView, screenToFlowPosition, getIntersectingNodes } = useReactFlow()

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

  const [showDocManager, setShowDocManager] = useState(false)
  const [showDocPicker, setShowDocPicker] = useState(false)
  const [showLinkedDocPicker, setShowLinkedDocPicker] = useState(false)
  const [graphRefLinkSourceId, setGraphRefLinkSourceId] = useState<string | null>(null)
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

  const selectedNodeId = useMemo(() => {
    const selectedNodes = rfNodes.filter((node) => node.selected)
    return selectedNodes.length === 1 ? selectedNodes[0].id : null
  }, [rfNodes])

  const handleOpenLinkedGraphPickerFromNode = useCallback((sourceId: string) => {
    setGraphRefLinkSourceId(sourceId)
    setShowLinkedDocPicker(true)
  }, [])

  // Filter State
  const [hideOrphans, setHideOrphans] = useState(false)
  const [filterText, setFilterText] = useState('')

  // Compute visible nodes based on filters
  const visibleNodesData = useMemo(() => {
    if (!doc) return { nodes: [], nodeIds: new Set<string>() }

    const nodeIds = new Set<string>()
    const edgeNodeIds = new Set<string>()

    // If hiding orphans, identify nodes with edges
    if (hideOrphans) {
      doc.edges.forEach((e) => {
        edgeNodeIds.add(String(e.source))
        edgeNodeIds.add(String(e.target))
      })
    }

    const filtered = doc.nodes.filter((n) => {
      // 1. Orphan check
      if (hideOrphans && !edgeNodeIds.has(String(n.id))) return false

      // 2. Search check
      if (filterText) {
        const term = filterText.toLowerCase()
        const matchLabel = n.label.toLowerCase().includes(term)
        const matchDesc = n.data.description?.toLowerCase().includes(term)
        return matchLabel || matchDesc
      }

      return true
    })

    filtered.forEach((n) => nodeIds.add(String(n.id)))

    // Debug filtering
    if (doc.nodes.length > 0 && filtered.length === 0) {
      console.warn('Filtering hidden all nodes!', {
        hideOrphans,
        filterText,
        total: doc.nodes.length,
      })
    } else {
      console.log('Visible nodes calculated:', {
        total: doc.nodes.length,
        visible: filtered.length,
        hideOrphans,
        filterText,
      })
    }

    return { nodes: filtered, nodeIds }
  }, [doc, version, hideOrphans, filterText])
  const { handleLayout } = useLayoutHandlers({
    doc,
    applyLayout,
    updateNode,
    visibleNodeIds: visibleNodesData.nodeIds,
  })

  const { handleExportJSON, handleExportSnapshot, handlePluginExport } = useExportHandlers({
    doc,
    rfNodes,
    rfEdges,
  })

  // Fit view when filter changes or new doc loaded (if significant change)
  // Fit view when filter changes or new doc loaded (if significant change)
  const prevVisibleCount = useRef(0)
  useEffect(() => {
    const currentCount = visibleNodesData.nodeIds.size

    // Only trigger if count changed significantly or first load
    // And ensure we have nodes to fit
    if (currentCount > 0 && currentCount !== prevVisibleCount.current) {
      prevVisibleCount.current = currentCount

      // Small timeout to allow nodes to render
      const timer = setTimeout(() => {
        void fitView({ padding: 0.2, duration: 500 })
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [visibleNodesData.nodeIds.size, fitView])

  const { handleImportJSON, handlePluginImport } = useImportHandlers({
    replaceDocument,
    onImportSuccess: () => {
      setTimeout(() => {
        void fitView({ padding: 0.2, duration: 300 })
      }, 100)
    },
  })

  const handleExportPreferences = useCallback(() => {
    const serialized = preferencesService.exportToJson()
    const blob = new Blob([serialized], { type: 'application/json' })
    const href = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = href
    anchor.download = `typograph-preferences-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(href)
  }, [])

  const handleImportPreferences = useCallback(async (file: File) => {
    try {
      const serialized = await file.text()
      await preferencesService.importFromJson(serialized)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to import preferences from this file.'
      window.alert(message)
    }
  }, [])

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
      remoteIcon?: string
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

  const handleSetQuickActionTypes = useCallback(
    (typeIds: string[]) => {
      updateConfiguration({ quickActionTypes: typeIds })
    },
    [updateConfiguration]
  )

  // Handle deleting node types
  const handleDeleteNodeType = useCallback(
    (typeId: string) => {
      const currentTypes = doc?.configuration?.nodeTypes || []
      const currentQuickActionTypes = doc?.configuration?.quickActionTypes
      const nextConfig: {
        nodeTypes: typeof currentTypes
        quickActionTypes?: string[]
      } = {
        nodeTypes: currentTypes.filter((t) => t.type !== typeId),
      }

      if (currentQuickActionTypes) {
        nextConfig.quickActionTypes = currentQuickActionTypes.filter((id) => id !== typeId)
      }

      updateConfiguration(nextConfig)
    },
    [doc?.configuration?.nodeTypes, doc?.configuration?.quickActionTypes, updateConfiguration]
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
    addReferencedNeighbor: handleOpenLinkedGraphPickerFromNode,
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

      // Log unique change types to see if we are looping
      // const types = new Set(changes.map(c => c.type))
      // console.log('[Shell] onNodesChange', Array.from(types))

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

  // Handle inserting a graph reference
  const handleInsertGraphRef = useCallback(
    (docId: string) => {
      const currentDocId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
          : 'typograph-main'
      if (docId === currentDocId) return

      const docInfo = documentRegistry.get(docId)
      if (!docInfo) return

      const position = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      })
      const placement = findOpenPositionNearPoint({
        anchor: position,
        isOccupied: (candidateRect) => getIntersectingNodes(candidateRect, true).length > 0,
      })

      addNode({
        type: 'box',
        label: docInfo.title,
        position: placement,
        data: {
          kind: 'service', // Default to service style for linked graphs
          graphId: docId,
          label: docInfo.title,
          description: `Reference to graph: **${docInfo.title}**`,
        },
      })
    },
    [addNode, getIntersectingNodes, screenToFlowPosition]
  )

  const handleOpenLinkedGraphPicker = useCallback(() => {
    if (!selectedNodeId) return
    handleOpenLinkedGraphPickerFromNode(selectedNodeId)
  }, [selectedNodeId, handleOpenLinkedGraphPickerFromNode])

  const handleInsertGraphRefLinked = useCallback(
    (docId: string, sourceId: string) => {
      const currentDocId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
          : 'typograph-main'
      if (docId === currentDocId) return

      const docInfo = documentRegistry.get(docId)
      if (!docInfo) return

      const rfNodesMap = new Map(rfNodes.map((node) => [node.id, node]))
      const getAbsolutePosition = (nodeId: string): { x: number; y: number } => {
        let x = 0
        let y = 0
        let currentId: string | undefined = nodeId
        while (currentId) {
          const node = rfNodesMap.get(currentId)
          if (!node) break
          x += node.position.x
          y += node.position.y
          currentId = node.parentId
        }
        return { x, y }
      }

      let position = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      })

      if (rfNodesMap.has(sourceId)) {
        const sourceNode = rfNodesMap.get(sourceId)
        const sourceAbsolute = getAbsolutePosition(sourceId)
        const sourceData = sourceNode?.data as { width?: number; height?: number } | undefined

        position = findConnectedNodePosition({
          sourceRect: {
            x: sourceAbsolute.x,
            y: sourceAbsolute.y,
            width: sourceNode?.measured?.width ?? sourceNode?.width ?? sourceData?.width ?? 260,
            height: sourceNode?.measured?.height ?? sourceNode?.height ?? sourceData?.height ?? 120,
          },
          direction: 'right',
          isOccupied: (candidateRect) =>
            getIntersectingNodes(candidateRect, true).some((node) => node.id !== sourceId),
        })
      } else {
        position = findOpenPositionNearPoint({
          anchor: position,
          isOccupied: (candidateRect) => getIntersectingNodes(candidateRect, true).length > 0,
        })
      }

      const newId = cryptoRandomId()
      const inserted = addNode({
        id: newId,
        type: 'box',
        label: docInfo.title,
        position,
        data: {
          kind: 'service',
          graphId: docId,
          label: docInfo.title,
          description: `Reference to graph: **${docInfo.title}**`,
        },
      })

      if (inserted) {
        addEdge(sourceId, newId)
      }
    },
    [addNode, addEdge, getIntersectingNodes, rfNodes, screenToFlowPosition]
  )

  const mermaidAppearanceConfig = useMemo(
    () =>
      resolveMermaidAppearanceConfig(doc?.theme || 'light', {
        mermaidTheme: doc?.configuration?.appearance?.mermaidTheme,
        mermaidThemeVariables: doc?.configuration?.appearance?.mermaidThemeVariables,
      }),
    [
      doc?.theme,
      doc?.configuration?.appearance?.mermaidTheme,
      doc?.configuration?.appearance?.mermaidThemeVariables,
    ]
  )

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
          mermaidTheme={mermaidAppearanceConfig.theme}
          mermaidThemeVariables={mermaidAppearanceConfig.themeVariables}
          mermaidDarkMode={mermaidAppearanceConfig.darkMode}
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
          themePlugins={pluginRegistry.getAllThemePlugins()}
          onExport={(format) => void handlePluginExport(format)}
          onImport={(format, file) => void handlePluginImport(format, file)}
          onExportPreferences={handleExportPreferences}
          onImportPreferences={(file) => void handleImportPreferences(file)}
          theme={doc.theme}
          onThemeChange={handleThemeChange}
          background={doc.configuration?.appearance?.background || 'dots'}
          onBackgroundChange={handleBackgroundChange}
          // Filter Props
          hideOrphans={hideOrphans}
          onToggleHideOrphans={() => setHideOrphans(!hideOrphans)}
          filterText={filterText}
          onFilterChange={setFilterText}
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
          onManageDocuments={() => setShowDocManager(true)}
          onInsertGraph={() => setShowDocPicker(true)}
        />

        {showDocManager && (
          <DocumentManagerModal
            onClose={() => setShowDocManager(false)}
            currentDocId={
              new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
            }
          />
        )}

        {showDocPicker && (
          <DocumentManagerModal
            onClose={() => setShowDocPicker(false)}
            currentDocId={
              new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
            }
            mode="select"
            onSelect={handleInsertGraphRef}
          />
        )}

        {showLinkedDocPicker && (
          <DocumentManagerModal
            onClose={() => {
              setShowLinkedDocPicker(false)
              setGraphRefLinkSourceId(null)
            }}
            currentDocId={
              new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
            }
            mode="select"
            onSelect={(docId) => {
              if (!graphRefLinkSourceId) return
              handleInsertGraphRefLinked(docId, graphRefLinkSourceId)
            }}
          />
        )}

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
          {(() => {
            const visibleNodes = rfNodes.filter((n) => visibleNodesData.nodeIds.has(n.id))
            const visibleEdges = rfEdges.filter(
              (e) =>
                visibleNodesData.nodeIds.has(e.source) && visibleNodesData.nodeIds.has(e.target)
            )
            console.log('GraphCanvas Render:', {
              rfNodes: rfNodes.length,
              visibleNodes: visibleNodes.length,
            })

            return (
              <GraphCanvas
                nodes={visibleNodes}
                edges={visibleEdges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChangeRF}
                onNodeDragStart={onNodeDragStart}
                onNodeDrag={combinedOnNodeDrag}
                onNodeDragStop={combinedOnNodeDragStop}
                onNodeClick={onNodeClick}
                showMinimap={showMinimap}
                background={doc.configuration?.appearance?.background || 'dots'}
              />
            )
          })()}
        </div>
      </div>

      {/* Desktop QuickActionsFab - hidden on mobile */}
      <div className="desktop-fab-wrapper">
        <QuickActionsFab
          nodeTypes={doc.configuration?.nodeTypes || []}
          quickActionTypeIds={doc.configuration?.quickActionTypes}
          onAddNode={handleAddNode}
          onDeleteSelected={handleDeleteSelection}
          onConnect={handleToggleLinkModeExclusive}
          onConnectSelected={handleConnectSelected}
          onInsertGraphRefLinked={handleOpenLinkedGraphPicker}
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
        quickActionTypeIds={doc.configuration?.quickActionTypes}
        onAddNode={handleAddNode}
        onDeleteSelected={handleDeleteSelection}
        selectionCount={selectionCount}
        panelMode={mobilePanelMode}
        onPanelModeChange={setMobilePanelMode}
        linkMode={linkMode}
        onConnect={handleToggleLinkModeExclusive}
        onInsertGraphRefLinked={handleOpenLinkedGraphPicker}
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
        previewEditorSide={userPrefs.documentPreviewEditorSide}
        onPreviewEditorSideChange={(side) => updatePrefs({ documentPreviewEditorSide: side })}
        onAddType={handleAddNodeType}
        onDeleteType={handleDeleteNodeType}
        onSetQuickActionTypes={handleSetQuickActionTypes}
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
