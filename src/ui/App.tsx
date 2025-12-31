import { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { ReactFlow, Background, Controls, MiniMap, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, type NodeMouseHandler, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { BoxNode } from '../nodes/BoxNode'
import type { TGraphDoc, TGraphState, TGraphEvent, TGraphNode, TGraphEdge } from '../core/graphSchema'
import { GraphDoc, DEFAULT_DOC, getDefaultDocWithLayout } from '../core/graphSchema'
import { elkLayout } from '../core/elkLayout'
import { DEFAULT_CONFIG } from '../core/config'
import { RecoveryAlert } from './RecoveryAlert'
import { TopMenu } from './TopMenu'
import { RightPanel } from './RightPanel'
import { EventLogViewer } from './EventLogViewer'
import { NodeDetailsModal } from './NodeDetailsModal'
import { QuickActionsFab } from './QuickActionsFab'
import { MobileControlBar } from './MobileControlBar'
import { applyThemeToDOM, getEffectiveTheme, getBackgroundConfig } from '../core/themeUtils'
import { pluginRegistry, registerDemoPlugins } from '../core/plugins'
import type { DesktopPanelMode } from './RightPanel'

// New Domain Imports
import { useGraphDocument } from './hooks/useGraphDocument'
import { GraphDocument } from '../modules/diagram/domain/models/GraphDocument'
import { Node as DomainNode } from '../modules/diagram/domain/models/Node'
import { Edge as DomainEdge } from '../modules/diagram/domain/models/Edge'
import { cryptoRandomId } from '../core/history'

const NODE_TYPES = { box: BoxNode }

import { useServices } from './hooks/useServices'
import { LandingPage } from './LandingPage'

export default function App() {
  const hasSavedDoc = !!localStorage.getItem('diagram-manager.doc')
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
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
  const { screenToFlowPosition, fitView, getNodes } = useReactFlow()
  // const { userService, graphService } = useServices() // Domain hook handles repo now

  // New Domain Hook
  const { doc, version, nodes: domainNodes, addNode: domainAddNode, addEdge: domainAddEdge, moveNode: domainMoveNode, removeNode: domainRemoveNode, removeNodes: domainRemoveNodes, save: domainSave,
    undo: domainUndo,
    redo: domainRedo,
    jumpTo: domainJumpTo,
    updateNode: domainUpdateNode,
    error,
    isSaving,
    isLoading
  } = useGraphDocument()

  // Local UI State
  const [showMinimap, setShowMinimap] = useState<boolean>(() => localStorage.getItem('diagram-manager.showMinimap') !== 'false')
  const [showEventLog, setShowEventLog] = useState(false)
  const [activeNodeDetails, setActiveNodeDetails] = useState<DomainNode | null>(null)
  const [desktopPanelMode, setDesktopPanelMode] = useState<DesktopPanelMode>('quarter')
  const [isTopMenuOpen, setIsTopMenuOpen] = useState(false)
  const [linkMode, setLinkMode] = useState(false)
  const [linkModeFirstNode, setLinkModeFirstNode] = useState<string | null>(null)

  const [mobilePanelMode, setMobilePanelMode] = useState<'hidden' | 'half' | 'full'>('hidden')
  const [activeGraphId, setActiveGraphId] = useState<string | null>(null) // Still needed if using userService? Hook handles "current".

  const [rfNodes, setRFNodes, onNodesChangeRF] = useNodesState<any>([])
  const [rfEdges, setRFEdges, onEdgesChangeRF] = useEdgesState<any>([])

  const [pluginsLoaded, setPluginsLoaded] = useState(false)

  useEffect(() => {
    localStorage.setItem('diagram-manager.showMinimap', String(showMinimap))
  }, [showMinimap])

  // Load plugins
  useEffect(() => {
    registerDemoPlugins().then(() => setPluginsLoaded(true))
  }, [])

  // Apply theme
  useEffect(() => {
    if (doc) {
      const effectiveTheme = getEffectiveTheme(doc.theme)
      applyThemeToDOM(effectiveTheme)
    }
  }, [doc?.theme])

  // Map Domain Entities to ReactFlow
  // Extract appearance config to stable values 
  const appearanceConfig = useMemo(() => ({
    mermaidTheme: doc?.configuration?.appearance?.mermaidTheme || 'default',
    mermaidThemeVariables: doc?.configuration?.appearance?.mermaidThemeVariables
  }), [doc?.configuration?.appearance?.mermaidTheme, doc?.configuration?.appearance?.mermaidThemeVariables])


  const onOpenDetails = useCallback((nodeId: string) => {
    const node = doc?.nodes.find(n => n.id.toString() === nodeId)
    if (node) setActiveNodeDetails(node)
  }, [doc])

  // Wrapper refs to avoid recursive deps (managed by RF nodes)
  const addNeighborRef = useRef<any>(null)
  const addNeighborWrapper = useCallback((...args: any[]) => addNeighborRef.current?.(...args), [])
  const deleteNodeRef = useRef<any>(null)
  const deleteNodeWrapper = useCallback((nodeId: string) => deleteNodeRef.current?.(nodeId), [])

  // Assign refs
  useEffect(() => {
    if (!doc) return

    addNeighborRef.current = (type: string, sourceId: string, side?: string) => {
      const source = doc.nodes.find(n => n.id.toString() === sourceId)
      if (!source) return

      const OFFSET = 250
      const newPos = { x: source.position.x + OFFSET, y: source.position.y }
      const newId = cryptoRandomId()

      domainAddNode({
        id: newId,
        type,
        label: type,
        position: newPos,
        data: {}
      })

      // Connect them
      domainAddEdge(sourceId, newId)
    }

    deleteNodeRef.current = (nodeId: string) => {
      domainRemoveNode(nodeId)
    }
  }, [doc, domainAddNode, domainRemoveNode, domainAddEdge])

  const toRFNode = useCallback((n: DomainNode) => {
    const typeDef = doc?.configuration?.nodeTypes?.find(t => t.type === n.type)
    return {
      id: n.id.toString(),
      type: 'box',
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
        onDeleteNode: deleteNodeWrapper
      },
      selected: false, // Managed by RF internal state? No, controlled.
    }
  }, [doc, appearanceConfig, onOpenDetails, addNeighborWrapper, deleteNodeWrapper])

  const toRFEdge = useCallback((e: DomainEdge) => ({
    id: e.id.toString(), source: e.source, target: e.target, label: e.label ?? '',
    animated: e.style?.animated ?? true,
    style: { strokeDasharray: e.style?.dashed ? '6 4' : undefined, stroke: e.style?.color || 'var(--accent)', strokeWidth: e.style?.width }
  }), [])

  // Link Mode Handlers
  const handleStartLinkMode = useCallback((nodeId: string) => {
    setLinkMode(true)
    setLinkModeFirstNode(nodeId)
  }, [])

  const handleLinkModeTap = useCallback((nodeId: string) => {
    if (linkMode && linkModeFirstNode && nodeId !== linkModeFirstNode) {
      domainAddEdge(linkModeFirstNode, nodeId)
      setLinkMode(false)
      setLinkModeFirstNode(null)
    }
  }, [linkMode, linkModeFirstNode, domainAddEdge])

  // Sync Domain -> RF
  // We depend on doc for initial load, and version for mutations
  useEffect(() => {
    if (!doc) return

    const nodeTypesDef = doc.configuration?.nodeTypes || []

    const newRFNodes = doc.nodes.map(n => {
      const typeDef = nodeTypesDef.find(t => t.type === n.type)
      return {
        id: n.id.toString(),
        type: 'box',
        position: { x: n.position.x, y: n.position.y },
        data: {
          label: n.label,
          kind: n.type,
          description: n.data.description,
          bgColor: n.data.bgColor ?? typeDef?.style?.bgColor,
          textColor: n.data.textColor ?? typeDef?.style?.textColor,
          customBgColor: n.data.bgColor,
          customTextColor: n.data.textColor,
          onOpenDetails: (nodeId: string) => {
            const node = doc.nodes.find(dn => dn.id.toString() === nodeId)
            if (node) setActiveNodeDetails(node)
          },
          selectionCount: 0,
          availableTypes: nodeTypesDef,
          mermaidTheme: doc.configuration?.appearance?.mermaidTheme || 'default',
          mermaidThemeVariables: doc.configuration?.appearance?.mermaidThemeVariables,
          addNeighbor: addNeighborWrapper,
          onDeleteNode: deleteNodeWrapper,
          onStartLinkMode: handleStartLinkMode,
          onLinkModeTap: handleLinkModeTap,
          linkMode: linkMode
        },
        selected: false,
      }
    })

    const newRFEdges = doc.edges.map(e => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      label: e.label ?? '',
      animated: e.style?.animated ?? true,
      style: {
        strokeDasharray: e.style?.dashed ? '6 4' : undefined,
        stroke: e.style?.color || 'var(--accent)',
        strokeWidth: e.style?.width
      }
    }))

    setRFNodes(newRFNodes)
    setRFEdges(newRFEdges)
  }, [doc, version, addNeighborWrapper, deleteNodeWrapper, handleStartLinkMode, handleLinkModeTap, linkMode, setRFNodes, setRFEdges])

  // --- Actions ---

  const onNodesChange = useCallback((changes: any[]) => {
    // Handle selection changes locally in RF state? 
    // Handle Move -> Domain
    // Handle Remove -> Domain

    onNodesChangeRF(changes)

    changes.forEach(change => {
      if (change.type === 'position' && change.dragging === false) { // distinct event?
        // Actually RF fires 'position' frequently. 
        // We generally sync onDragStop in onNodeDragStop handler instead to avoid spam.
      }
      if (change.type === 'remove') {
        domainRemoveNode(change.id)
      }
    })
  }, [domainRemoveNode, onNodesChangeRF])

  // Custom handlers replacing 'pushEvent'
  const handleAddNode = (kind: string) => {
    const center = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    // (Overlap logic omitted for brevity in first pass, can restore)
    domainAddNode({
      id: cryptoRandomId(),
      type: kind,
      label: kind,
      position: center,
      data: {}
    })
  }

  const handleDeleteSelection = () => {
    // Get selected IDs from rfNodes
    const selected = rfNodes.filter((n: any) => n.selected).map((n: any) => n.id)
    if (selected.length > 0) domainRemoveNodes(selected)
  }

  // selectionCount for UI
  const selectionCount = rfNodes.filter((n: any) => n.selected).length





  // --- Render ---

  const handleTitleChange = useCallback((t: string) => { /* setDoc(d => ({ ...d, title: t })) */ }, [])
  const handleEdgeChange = useCallback((id: string, patch: any) => {
    // TODO: domainUpdateEdge(id, patch)
    console.log('Update edge', id, patch)
  }, [])


  if (!doc || isLoading) return <div className="loading">Loading Diagram...</div>

  // We need to reconstruct 'current' node list? 
  // rfNodes is the source of truth for RENDER, but doc is source of TRUTH for data.
  // The useEffect syncs them.

  return (
    <div className="app">
      {/* Recovery Alert omitted for now - repo handles it */}

      {activeNodeDetails && (
        <NodeDetailsModal
          title={activeNodeDetails.label}
          content={activeNodeDetails.data.description || '*No description provided*'}
          onClose={() => setActiveNodeDetails(null)}
        />
      )}

      <div className="main-content">
        <TopMenu
          onLayout={() => { }} // TODO: Elk layout trigger
          onFit={() => fitView({ padding: 0.2 })}
          onAddNode={handleAddNode}
          onDelete={handleDeleteSelection}
          onConnect={() => { }}
          onUndo={domainUndo}
          onRedo={domainRedo}
          onPurge={() => { }}
          onExportJSON={() => { }}
          onExportSnapshot={() => { }}
          onImportJSON={() => { }}
          onShowHistory={() => setShowEventLog(true)}
          unsavedCount={doc.events.length} // Rough proxy
          selectionCount={selectionCount}
          showMinimap={showMinimap}
          onToggleMinimap={() => setShowMinimap(s => !s)}
          availableTypes={doc.configuration?.nodeTypes || []}
          exportPlugins={pluginRegistry.getAllExportPlugins()}
          importPlugins={pluginRegistry.getAllImportPlugins()}
          onExport={() => { }}
          onImport={() => { }}
          theme={doc.theme}
          onThemeChange={() => { }}
          background={'dots'}
          onBackgroundChange={() => { }}
          mermaidTheme={'default'}
          onMermaidThemeChange={() => { }}
          layoutAlgorithm={'layered'}
          onLayoutAlgorithmChange={() => { }}
          layoutDirection={'DOWN'}
          onLayoutDirectionChange={() => { }}
          edgeRouting={'ORTHOGONAL'}
          onEdgeRoutingChange={() => { }}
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
            defaultEdgeOptions={{ animated: true }}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            proOptions={{ hideAttribution: true }}
          >
            <Background {...getBackgroundConfig(doc.configuration?.appearance?.background || 'dots')} />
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
          onConnect={() => { }}
          linkMode={linkMode}
          onLinkModeChange={setLinkMode}
          linkModeSelectionCount={linkModeFirstNode ? 1 : 0}
          selectionCount={selectionCount}
          hidden={isTopMenuOpen}
        />
      </div>

      {/* Mobile-only unified control bar */}
      <MobileControlBar
        nodeTypes={doc.configuration?.nodeTypes || []}
        onAddNode={handleAddNode}
        onDeleteSelected={handleDeleteSelection}
        selectionCount={selectionCount}
        panelMode={mobilePanelMode}
        onPanelModeChange={setMobilePanelMode}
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
        onAddType={() => { }}
        onDeleteType={() => { }}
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



function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  a.click()
}
