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
import { useState, useCallback, useEffect, useRef, useMemo } from 'react'

import '@xyflow/react/dist/style.css'

// New Domain Imports
import { EventLogViewer } from './EventLogViewer'
import { useGraphDocument } from './hooks/useGraphDocument'
import { LandingPage } from './LandingPage'
import { MobileControlBar } from './MobileControlBar'
import { NodeDetailsModal } from './NodeDetailsModal'
import { QuickActionsFab } from './QuickActionsFab'
import { RightPanel } from './RightPanel'
import { TopMenu } from './TopMenu'
import { DEFAULT_CONFIG } from '../core/config'
import { elkLayout } from '../core/elkLayout'
import { GraphDoc } from '../core/graphSchema'
import { cryptoRandomId } from '../core/history'
import { pluginRegistry } from '../core/plugins'
import { applyThemeToDOM, getEffectiveTheme, getBackgroundConfig } from '../core/themeUtils'
import { Edge as DomainEdge } from '../modules/diagram/domain/models/Edge'
import { GraphDocument } from '../modules/diagram/domain/models/GraphDocument'
import { Node as DomainNode } from '../modules/diagram/domain/models/Node'
import { GraphDocumentMapper } from '../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import { BoxNode } from '../nodes/BoxNode'

import type { DesktopPanelMode } from './RightPanel'
import type { TTheme, TMermaidTheme, TBackgroundPattern } from '../core/graphSchema'

const NODE_TYPES = { box: BoxNode }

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
  const { screenToFlowPosition, fitView, getNodes } = useReactFlow()
  // const { userService, graphService } = useServices() // Domain hook handles repo now

  // New Domain Hook
  const {
    doc,
    version,
    nodes: domainNodes,
    addNode: domainAddNode,
    addEdge: domainAddEdge,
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
  const [linkMode, setLinkMode] = useState(false)
  const [linkModeFirstNode, setLinkModeFirstNode] = useState<string | null>(null)

  const [mobilePanelMode, setMobilePanelMode] = useState<'hidden' | 'half' | 'full'>('hidden')
  const [activeGraphId, setActiveGraphId] = useState<string | null>(null) // Still needed if using userService? Hook handles "current".

  const [rfNodes, setRFNodes, onNodesChangeRF] = useNodesState<any>([])
  const [rfEdges, setRFEdges, onEdgesChangeRF] = useEdgesState<any>([])

  // Ref for file input
  const fileInputRef = useRef<HTMLInputElement>(null)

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

  // Wrapper refs to avoid recursive deps (managed by RF nodes)
  const addNeighborRef = useRef<any>(null)
  const addNeighborWrapper = useCallback((...args: any[]) => addNeighborRef.current?.(...args), [])
  const deleteNodeRef = useRef<any>(null)
  const deleteNodeWrapper = useCallback((nodeId: string) => deleteNodeRef.current?.(nodeId), [])

  // Link Mode Handlers
  const handleStartLinkMode = useCallback((nodeId: string) => {
    setLinkMode(true)
    setLinkModeFirstNode(nodeId)
  }, [])

  const handleLinkModeTap = useCallback(
    (nodeId: string) => {
      if (linkMode && linkModeFirstNode && nodeId !== linkModeFirstNode) {
        domainAddEdge(linkModeFirstNode, nodeId)
        setLinkMode(false)
        setLinkModeFirstNode(null)
      }
    },
    [linkMode, linkModeFirstNode, domainAddEdge]
  )

  // Assign refs
  useEffect(() => {
    if (!doc) return

    addNeighborRef.current = (type: string, sourceId: string, side?: string) => {
      const source = doc.nodes.find((n) => n.id.toString() === sourceId)
      if (!source) return

      const OFFSET = 250
      const newPos = { x: source.position.x + OFFSET, y: source.position.y }
      const newId = cryptoRandomId()

      domainAddNode({
        id: newId,
        type,
        label: type,
        position: newPos,
        data: {},
      })

      // Connect them
      domainAddEdge(sourceId, newId)
    }

    deleteNodeRef.current = (nodeId: string) => {
      domainRemoveNode(nodeId)
    }
  }, [doc, domainAddNode, domainRemoveNode, domainAddEdge])

  const toRFNode = useCallback(
    (n: DomainNode) => {
      const typeDef = doc?.configuration?.nodeTypes?.find((t) => t.type === n.type)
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
      animated: e.style?.animated ?? true,
      style: {
        strokeDasharray: e.style?.dashed ? '6 4' : undefined,
        stroke: e.style?.color || 'var(--accent)',
        strokeWidth: e.style?.width,
      },
    }),
    []
  )

  // Sync Domain -> RF
  // We depend on doc for initial load, and version for mutations
  useEffect(() => {
    if (!doc) return

    setRFNodes((currentNodes) => {
      const uiStateMap = new Map(
        currentNodes.map((n: any) => [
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

  // --- Actions ---

  const onNodesChange = useCallback(
    (changes: any[]) => {
      // Handle selection changes locally in RF state?
      // Handle Move -> Domain
      // Handle Remove -> Domain

      onNodesChangeRF(changes)

      changes.forEach((change) => {
        if (change.type === 'position' && change.dragging === false) {
          // distinct event?
          // Actually RF fires 'position' frequently.
          // We generally sync onDragStop in onNodeDragStop handler instead to avoid spam.
        }
        if (change.type === 'remove') {
          domainRemoveNode(change.id)
        }
      })
    },
    [domainRemoveNode, onNodesChangeRF]
  )

  // Custom handlers replacing 'pushEvent'
  const handleAddNode = (kind: string) => {
    const center = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    // (Overlap logic omitted for brevity in first pass, can restore)
    domainAddNode({
      id: cryptoRandomId(),
      type: kind,
      label: kind,
      position: center,
      data: {},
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

  const handleTitleChange = useCallback((t: string) => {
    /* setDoc(d => ({ ...d, title: t })) */
  }, [])
  const handleEdgeChange = useCallback((id: string, patch: any) => {
    // TODO: domainUpdateEdge(id, patch)
  }, [])

  const handleLayout = useCallback(async () => {
    if (!doc) return
    const layoutOptions = doc.configuration?.layout || {
      algorithm: 'layered',
      direction: 'DOWN',
      edgeRouting: 'ORTHOGONAL',
    }

    // Transform to ELK-ready graph
    // Note: ELK expects explicit nodes/edges arrays in the first argument
    const nodes = doc.nodes.map((n) => ({ ...n.toDTO(), width: 180, height: 100 }))
    const edges = doc.edges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
    }))

    try {
      const positions = await elkLayout({ nodes, edges }, layoutOptions as any)

      const updates = Object.entries(positions).map(([id, pos]) => ({
        nodeId: id,
        x: pos.x,
        y: pos.y,
      }))

      domainApplyLayout(updates)
      setTimeout(() => fitView({ padding: 0.2, duration: 800 }), 100)
    } catch (err) {
      console.error('Layout failed:', err)
    }
  }, [doc, domainApplyLayout, fitView])

  const handleConfigChange = (key: string, value: any) => {
    domainUpdateConfiguration({
      layout: {
        ...(doc?.configuration?.layout || {}),
        [key]: value,
      },
    })
  }

  // Export/Import Handlers
  const handleExportJSON = useCallback(() => {
    if (!doc) return
    try {
      const dto = GraphDocumentMapper.toDTO(doc)
      const json = JSON.stringify(dto, null, 2)
      download(`diagram-${Date.now()}.json`, json)
    } catch (err) {
      console.error('Export failed:', err)
      alert('Failed to export JSON')
    }
  }, [doc])

  const handleExportSnapshot = useCallback(() => {
    if (!doc) return
    const html = generateHTMLSnapshot(doc, rfNodes, rfEdges)
    download(`diagram-snapshot-${Date.now()}.html`, html)
  }, [doc, rfNodes, rfEdges])

  const handleImportJSON = useCallback(
    async (file: File) => {
      const reader = new FileReader()
      reader.onload = async (e) => {
        try {
          const dto = JSON.parse(e.target?.result as string)
          const validated = GraphDoc.parse(dto)
          const restored = GraphDocumentMapper.toDomain(validated)

          // Use domain layer to replace document
          const success = await domainReplaceDocument(restored)
          if (!success) {
            alert('Failed to import diagram')
          }
        } catch (err) {
          console.error('Import failed:', err)
          alert('Failed to import: Invalid JSON format')
        }
      }
      reader.readAsText(file)
    },
    [domainReplaceDocument]
  )

  const handlePluginExport = useCallback(
    async (format: string) => {
      if (!doc) return
      const plugin = pluginRegistry.getExportPlugin(format)
      if (!plugin) return

      try {
        const config = doc.configuration || DEFAULT_CONFIG
        const output = await plugin.export(GraphDocumentMapper.toDTO(doc), config as any)
        download(`diagram-${Date.now()}${plugin.extension}`, output)
      } catch (err: any) {
        console.error(`Export failed for ${format}:`, err)
        alert(`Export failed: ${err.message}`)
      }
    },
    [doc]
  )

  const handlePluginImport = useCallback(
    (format: string, file: File) => {
      const plugin = pluginRegistry.getImportPlugin(format)
      if (!plugin) return

      const reader = new FileReader()
      reader.onload = async (e) => {
        try {
          const content = e.target?.result as string
          const dto = await plugin.import(content)
          const validated = GraphDoc.parse(dto)
          const restored = GraphDocumentMapper.toDomain(validated)

          // Use domain layer to replace document
          const success = await domainReplaceDocument(restored)
          if (!success) {
            alert(`Import failed: Could not save diagram`)
          }
        } catch (err: any) {
          console.error(`Import failed for ${format}:`, err)
          alert(`Import failed: ${err.message}`)
        }
      }
      reader.readAsText(file)
    },
    [domainReplaceDocument]
  )

  const handlePurge = useCallback(async () => {
    if (!confirm('This will delete all your diagrams. Are you sure?')) return

    // Use domain layer to purge and reset
    const success = await domainPurgeAndReset()
    if (!success) {
      alert('Failed to clear diagrams')
    }
  }, [domainPurgeAndReset])

  // Theme/Appearance Handlers
  const handleThemeChange = useCallback(
    (theme: TTheme) => {
      if (!doc) return
      // Update doc.theme directly at root level (matches schema)
      domainUpdateTheme(theme)
    },
    [doc, domainUpdateTheme]
  )

  const handleBackgroundChange = useCallback(
    (background: TBackgroundPattern) => {
      if (!doc) return
      domainUpdateConfiguration({
        appearance: {
          ...doc.configuration?.appearance,
          background,
        },
      })
    },
    [doc, domainUpdateConfiguration]
  )

  const handleMermaidThemeChange = useCallback(
    (mermaidTheme: TMermaidTheme) => {
      if (!doc) return
      domainUpdateConfiguration({
        appearance: {
          ...doc.configuration?.appearance,
          mermaidTheme,
        },
      })
    },
    [doc, domainUpdateConfiguration]
  )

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
          onConnect={() => setLinkMode((prev) => !prev)}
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
            defaultEdgeOptions={{ animated: true }}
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
          onConnect={() => setLinkMode((prev) => !prev)}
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
        onConnect={() => setLinkMode((prev) => !prev)}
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

function download(name: string, text: string) {
  const a = document.createElement('a')
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  a.href = url
  a.download = name
  a.click()
  // Clean up the blob URL to prevent memory leaks
  setTimeout(() => URL.revokeObjectURL(url), 100)
}

function generateHTMLSnapshot(doc: GraphDocument, nodes: any[], edges: any[]): string {
  // Generate a standalone HTML file with embedded diagram
  // Escape HTML to prevent XSS
  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

  const jsonData = JSON.stringify(GraphDocumentMapper.toDTO(doc), null, 2)

  return `<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(doc.title)} - Diagram Snapshot</title>
  <meta charset="utf-8">
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      max-width: 1200px;
      margin: 40px auto;
      padding: 20px;
      background: #f5f5f5;
    }
    h1 {
      color: #333;
      border-bottom: 2px solid #007bff;
      padding-bottom: 10px;
    }
    .metadata {
      background: white;
      padding: 15px;
      border-radius: 8px;
      margin: 20px 0;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    pre {
      background: #1e1e1e;
      color: #d4d4d4;
      padding: 20px;
      border-radius: 8px;
      overflow-x: auto;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(doc.title)}</h1>
  <div class="metadata">
    <p><strong>Nodes:</strong> ${nodes.length}</p>
    <p><strong>Edges:</strong> ${edges.length}</p>
    <p><strong>Theme:</strong> ${escapeHtml(doc.theme)}</p>
    <p><strong>Exported:</strong> ${escapeHtml(new Date().toLocaleString())}</p>
  </div>
  <h2>Diagram Data (JSON)</h2>
  <pre>${escapeHtml(jsonData)}</pre>
</body>
</html>`
}
