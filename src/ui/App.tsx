import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react'
import { useState, useCallback, useEffect, useMemo } from 'react'

import '@xyflow/react/dist/style.css'

// New Domain Imports
import { EventLogViewer } from './EventLogViewer'
import { useExportHandlers } from './handlers/useExportHandlers'
import { useImportHandlers } from './handlers/useImportHandlers'
import { useLayoutHandlers } from './handlers/useLayoutHandlers'
import { useLinkModeHandlers } from './handlers/useLinkModeHandlers'
import { useNodeHandlers } from './handlers/useNodeHandlers'
import { useThemeHandlers } from './handlers/useThemeHandlers'
import { useGraphDocument } from './hooks/useGraphDocument'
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

// Handler Hooks

import type { DesktopPanelMode } from './RightPanel'
import type { AppNode, AppEdge } from '../types/reactflow'

const NODE_TYPES = { box: BoxNode }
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
      return {
        id: n.id.toString(),
        type: 'box' as const,
        position: { x: n.position.x, y: n.position.y },
        data: {
          label: n.label,
          kind: n.type,
          description: n.data.description,
          bgColor: n.data.bgColor ?? typeDef?.style?.bgColor,
          textColor: n.data.textColor ?? typeDef?.style?.textColor,
          customBgColor: n.data.bgColor,
          customTextColor: n.data.textColor,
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
          onToggleExpand: (id: string, expanded: boolean) => {
            // Will trigger a domain update, which will cycle back via useEffect
            // preserving the expanded state in the domain model
            domainUpdateNode(id, { data: { expanded } })
          },
          expanded: n.data.expanded,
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
    ]
  )

  const toRFEdge = useCallback(
    (e: DomainEdge) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      label: e.label ?? '',
      type: 'smart' as const,
      animated: e.style?.animated ?? true,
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
      },
    }),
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
          },
        ])
      )

      return doc.nodes.map((n) => {
        const fresh = toRFNode(n)
        const ui = uiStateMap.get(fresh.id)

        if (ui) {
          // Preserve UI state if matching node exists
          return {
            ...fresh,
            selected: ui.selected,
            dragging: ui.dragging,
            // If dragging, trust UI position over domain position to prevent snapping back
            position: ui.dragging ? ui.position : fresh.position,
            // Preserve measured dimensions to prevent layout jitter/flicker
            width: ui.width,
            height: ui.height,
            measured: ui.measured,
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
    },
    [domainRemoveNode, onNodesChangeRF]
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
        />

        <div className="canvas-container">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChangeRF}
            onNodeDragStop={(_, node) => {
              domainMoveNode(node.id, node.position.x, node.position.y)
            }}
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
              } else {
                // Normal selection handled by RF
              }
            }}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            defaultEdgeOptions={{ animated: true, type: 'smart' }}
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
      />

      <RightPanel
        doc={doc as any} // Temporary cast until strict typing match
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
