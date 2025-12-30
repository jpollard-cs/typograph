import { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { ReactFlow, Background, Controls, MiniMap, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, type NodeMouseHandler, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { BoxNode } from '../nodes/BoxNode'
import type { TGraphDoc, TGraphState, TGraphEvent, TGraphNode, TGraphEdge } from '../core/graphSchema'
import { GraphDoc, DEFAULT_DOC, getDefaultDocWithLayout } from '../core/graphSchema'
import { applyEvent, replay, newEvent, cryptoRandomId } from '../core/history'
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
import { pluginRegistry } from '../core/plugins'
import type { DesktopPanelMode } from './RightPanel'

const NODE_TYPES = { box: BoxNode }

// Moved to graphSchema.ts

import { migrateToDoc } from '../core/migrations'
import { useServices } from './hooks/useServices'



import { LandingPage } from './LandingPage'

export default function App() {
  // Check if we have a saved doc to decide initial view
  // Check if we have a saved doc to decide initial view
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
  const { userService, graphService } = useServices()

  const [doc, setDoc] = useState<TGraphDoc>(DEFAULT_DOC)
  const [activeGraphId, setActiveGraphId] = useState<string | null>(null)

  const [cursor, setCursor] = useState<number>(0)
  const [lastSavedCursor, setLastSavedCursor] = useState<number>(0)
  const [recoveryState, setRecoveryState] = useState<{ count: number, doc: TGraphDoc } | null>(null)
  const [showMinimap, setShowMinimap] = useState<boolean>(() => {
    return localStorage.getItem('diagram-manager.showMinimap') !== 'false'
  })
  const [showEventLog, setShowEventLog] = useState(false)
  const [activeNodeDetails, setActiveNodeDetails] = useState<TGraphNode | null>(null)
  const [desktopPanelMode, setDesktopPanelMode] = useState<DesktopPanelMode>('quarter')
  const [mobilePanelMode, setMobilePanelMode] = useState<'hidden' | 'half' | 'full'>('hidden')
  const [isTopMenuOpen, setIsTopMenuOpen] = useState(false)

  const current = useMemo<TGraphState>(() => replay(doc, Math.min(cursor, (doc as any).events?.length ?? 0)), [doc, cursor])

  const onOpenDetails = useCallback((nodeId: string) => {
    const node = current.nodes.find(n => n.id === nodeId)
    if (node) setActiveNodeDetails(node)
  }, [current.nodes])

  useEffect(() => {
    localStorage.setItem('diagram-manager.showMinimap', String(showMinimap))
  }, [showMinimap])

  // Apply theme when doc changes
  useEffect(() => {
    const effectiveTheme = getEffectiveTheme(doc.theme)
    applyThemeToDOM(effectiveTheme)
  }, [doc.theme])

  // Apply auto-layout to default doc on mount if it's the initial default
  useEffect(() => {
    if (doc === DEFAULT_DOC) {
      getDefaultDocWithLayout().then(layoutedDoc => {
        setDoc(prev => {
          // Only apply layout if the document hasn't been modified (is still the default reference)
          // or effectively empty events. 
          if (prev === DEFAULT_DOC) {
            return layoutedDoc
          }
          return prev
        })

        // Give React time to render the nodes before fitting view
        setTimeout(() => fitView({ padding: 0.2 }), 300)
      })
    }
  }, [])

  // Initialize User and Graph
  useEffect(() => {
    async function init() {
      try {
        const user = await userService.getCurrentUser()
        const graphs = await graphService.listGraphs(user.id)

        if (graphs.length > 0) {
          // Load the first graph found
          const g = graphs[0]
          setActiveGraphId(g.id)
          setDoc(g.doc)
          const len = g.doc.events?.length ?? 0
          setCursor(len)
          setLastSavedCursor(len)
        } else {
          // Create a new graph if none exists
          const g = await graphService.createGraph('Untitled Graph', user.id)
          setActiveGraphId(g.id)
          // doc is already DEFAULT_DOC
        }
      } catch (e) {
        console.error('Failed to init services', e)
      }
    }
    init()
  }, [userService, graphService])

  // Removed legacy recovery check - handled by Repo migration logic partially, 
  // but if we want to keep the explicit "Recovery Alert" UI we need to adapt it.
  // For now, let's trust the repo migration to just load it.
  // If we really want the "Alert" behavior, we'd need to check if the loaded graph has unsaved events? 
  // But legacy "unsaved" meant just not closed properly? 
  // Actually, the legacy logic checked `localStorage.getItem('diagram-manager.doc')`.
  // The repo migrates this into a saved graph. 
  // So the "Recovery" UI is effectively replaced by "Just loading the saved graph".




  const [nodes, setNodes, onNodesChange] = useNodesState<any>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>([])
  const [linkMode, setLinkMode] = useState(false)
  const [linkModeFirstNode, setLinkModeFirstNode] = useState<string | null>(null)

  // Derive selection count directly from state to avoid extra renders/redeclaration issues
  const selectionCount = nodes.filter(n => n.selected).length + edges.filter(e => e.selected).length

  // Break dependency cycle: addNeighbor -> pushEvent -> toRFNode -> addNeighbor
  const addNeighborRef = useRef<any>(null)
  const addNeighborWrapper = useCallback((...args: any[]) => {
    addNeighborRef.current?.(...args)
  }, [])

  // Similar pattern for deleteNode to avoid dependency cycles
  const deleteNodeRef = useRef<any>(null)
  const deleteNodeWrapper = useCallback((nodeId: string) => {
    deleteNodeRef.current?.(nodeId)
  }, [])

  // Similar pattern for handleNodeLongPress to avoid dependency cycles
  const handleNodeLongPressRef = useRef<any>(null)
  const handleNodeLongPressWrapper = useCallback((nodeId: string) => {
    handleNodeLongPressRef.current?.(nodeId)
  }, [])

  // Similar pattern for handleLinkModeTap to avoid dependency cycles
  const handleLinkModeTapRef = useRef<any>(null)
  const handleLinkModeTapWrapper = useCallback((nodeId: string) => {
    handleLinkModeTapRef.current?.(nodeId)
  }, [])

  // Similar pattern for handleStartLinkMode to avoid dependency cycles
  const handleStartLinkModeRef = useRef<any>(null)
  const handleStartLinkModeWrapper = useCallback((nodeId: string) => {
    handleStartLinkModeRef.current?.(nodeId)
  }, [])

  // Extract appearance config to stable values to avoid deep nested dependencies
  const appearanceConfig = useMemo(() => ({
    mermaidTheme: doc.configuration?.appearance?.mermaidTheme || 'default',
    mermaidThemeVariables: doc.configuration?.appearance?.mermaidThemeVariables
  }), [doc.configuration?.appearance?.mermaidTheme, doc.configuration?.appearance?.mermaidThemeVariables])

  // helper to convert to RF nodes/edges including addNeighbor function
  const toRFNode = useCallback((n: TGraphNode) => {
    const typeDef = doc.configuration?.nodeTypes?.find(t => t.type === n.type)
    // Track both the raw custom colors (for detecting overrides) and effective colors (for rendering)
    const customBgColor = (n.data as any).bgColor
    const customTextColor = (n.data as any).textColor
    return {
      id: n.id,
      type: 'box',
      position: n.position,
      data: {
        label: n.label,
        kind: n.type,
        description: (n.data as any).description,
        // Effective colors for rendering (with fallback)
        bgColor: customBgColor ?? typeDef?.style?.bgColor,
        textColor: customTextColor ?? typeDef?.style?.textColor,
        // Raw custom colors to detect if user has overrides (for NodeEditor)
        customBgColor,
        customTextColor,
        addNeighbor: addNeighborWrapper,
        onDeleteNode: deleteNodeWrapper,
        onLongPress: handleNodeLongPressWrapper,
        onLinkModeTap: handleLinkModeTapWrapper,
        onStartLinkMode: handleStartLinkModeWrapper,
        linkMode,
        id: n.id,
        selectionCount,
        availableTypes: doc.configuration?.nodeTypes || [],
        onOpenDetails,
        mermaidTheme: appearanceConfig.mermaidTheme,
        mermaidThemeVariables: appearanceConfig.mermaidThemeVariables
      },
      selected: false,
    }
  }, [doc.configuration?.nodeTypes, appearanceConfig, addNeighborWrapper, deleteNodeWrapper, handleNodeLongPressWrapper, handleLinkModeTapWrapper, handleStartLinkModeWrapper, linkMode, selectionCount, onOpenDetails])

  const toRFEdge = useCallback((e: TGraphEdge) => ({
    id: e.id, source: e.source, target: e.target, label: e.label ?? '',
    animated: e.style?.animated ?? true,
    style: { strokeDasharray: e.style?.dashed ? '6 4' : undefined, stroke: e.style?.color || 'var(--accent)', strokeWidth: e.style?.width },
    selected: (e as any).selected
  }), [])

  // initial sync and on current replay change
  useEffect(() => {
    setNodes((prev) => current.nodes.map(n => {
      const newNode = toRFNode(n)
      const existing = prev.find(p => p.id === n.id)
      if (existing) newNode.selected = existing.selected
      return newNode
    }))
    setEdges((prev) => current.edges.map(e => {
      const newEdge = toRFEdge(e)
      const existing = prev.find(p => p.id === e.id)
      if (existing) newEdge.selected = existing.selected
      return newEdge
    }))
  }, [current, toRFNode, toRFEdge, setNodes, setEdges])

  // persist changes
  useEffect(() => {
    if (activeGraphId && doc !== DEFAULT_DOC) {
      // Debounce this better in reality, but for now:
      const save = async () => {
        await graphService.updateGraphContent(activeGraphId as any, doc)
      }
      save()
    }
  }, [doc, activeGraphId, graphService])

  const pushEvent = useCallback((ev: TGraphEvent | TGraphEvent[]) => {
    const events = Array.isArray(ev) ? ev : [ev]
    if (events.length === 0) return

    const newDoc = { ...doc, events: [...((doc as any).events || []).slice(0, cursor), ...events] }
    setDoc(newDoc)
    setCursor(c => c + events.length)

    // apply incrementally for snappy UI
    let next = current
    for (const e of events) {
      next = applyEvent(next, e)
    }
    setNodes((prev) => next.nodes.map(n => {
      const newNode = toRFNode(n)
      const existing = prev.find((p: any) => p.id === n.id)
      if (existing) newNode.selected = existing.selected
      return newNode
    }))
    setEdges((prev) => next.edges.map(e => {
      const newEdge = toRFEdge(e)
      const existing = prev.find((p: any) => p.id === e.id)
      if (existing) newEdge.selected = existing.selected
      return newEdge
    }))
  }, [doc, cursor, current, toRFNode, toRFEdge])

  const onConnect = useCallback((params: any) => {
    const edge: TGraphEdge = { id: cryptoRandomId(), source: params.source, target: params.target, label: '', style: { animated: true }, data: {} as any }
    pushEvent(newEvent('add_edge', { edge }))
  }, [pushEvent])



  const addNeighbor = useCallback((kind: string, fromId: string, side: 'left' | 'right' | 'top' | 'bottom') => {
    const base = current.nodes.find(n => n.id === fromId)
    const offset = 260
    let dx = 0, dy = 0
    if (side === 'right') dx = offset
    if (side === 'left') dx = -offset
    if (side === 'top') dy = -offset
    if (side === 'bottom') dy = offset

    const typeDef = doc.configuration?.nodeTypes?.find(t => t.type === kind)
    const newPos = { x: (base?.position.x ?? 0) + dx, y: (base?.position.y ?? 0) + dy }

    // Smart placement: Check for overlaps and nudge existing nodes
    const NODE_WIDTH = 180 // slightly larger than actual to add padding
    const NODE_HEIGHT = 80

    const currentNodes = getNodes()
    const overlapping = currentNodes.filter(n => {
      // AABB collision detection
      const l1 = newPos.x, r1 = newPos.x + NODE_WIDTH
      const t1 = newPos.y, b1 = newPos.y + NODE_HEIGHT

      const l2 = n.position.x, r2 = n.position.x + NODE_WIDTH
      const t2 = n.position.y, b2 = n.position.y + NODE_HEIGHT

      return !(l2 > r1 || r2 < l1 || t2 > b1 || b2 < t1)
    })

    const events: TGraphEvent[] = []

    if (overlapping.length > 0) {
      // Nudge overlapping nodes away
      overlapping.forEach(n => {
        // Calculate overlap vector
        const cx1 = newPos.x + NODE_WIDTH / 2
        const cy1 = newPos.y + NODE_HEIGHT / 2
        const cx2 = n.position.x + NODE_WIDTH / 2
        const cy2 = n.position.y + NODE_HEIGHT / 2

        let dx = cx2 - cx1
        let dy = cy2 - cy1

        // If centers are perfectly aligned, push randomly
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
          dx = (Math.random() - 0.5) * 10
          dy = (Math.random() - 0.5) * 10
        }

        // Normalize and push
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const pushX = (dx / dist) * (NODE_WIDTH * 1.2) // Push further
        const pushY = (dy / dist) * (NODE_HEIGHT * 1.2)

        events.push(newEvent('move_node', {
          id: n.id,
          position: { x: n.position.x + pushX, y: n.position.y + pushY }
        }))
      })
    }

    const n: TGraphNode = {
      id: cryptoRandomId(),
      type: kind as any,
      label: typeDef?.label || kind,
      position: newPos,
      data: {
        description: '',
        // Don't copy type colors - let nodes inherit from type definition
        // Colors will only be stored here if user explicitly customizes this node
      } as any
    }

    const source = (side === 'left' || side === 'top') ? n.id : fromId
    const target = (side === 'left' || side === 'top') ? fromId : n.id
    const edge: TGraphEdge = { id: cryptoRandomId(), source, target, style: { animated: true } }

    events.push(newEvent('add_node', { node: n }))
    events.push(newEvent('add_edge', { edge }))

    pushEvent(events)
  }, [current, pushEvent, getNodes, doc.configuration?.nodeTypes])

  useEffect(() => {
    addNeighborRef.current = addNeighbor
  }, [addNeighbor])

  // Delete a single node by ID
  const deleteNode = useCallback((nodeId: string) => {
    // Also remove edges connected to this node
    const connectedEdges = current.edges.filter(e => e.source === nodeId || e.target === nodeId)
    const events: TGraphEvent[] = []
    connectedEdges.forEach(e => events.push(newEvent('remove_edge', { id: e.id })))
    events.push(newEvent('remove_node', { id: nodeId }))
    pushEvent(events)
  }, [current.edges, pushEvent])

  useEffect(() => {
    deleteNodeRef.current = deleteNode
  }, [deleteNode])

  function fit() {
    fitView({ padding: 0.2 })
  }

  function addNode(kind: string) {
    const typeDef = doc.configuration?.nodeTypes?.find(t => t.type === kind)
    const center = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })

    // Smart placement: Check for overlaps and nudge existing nodes
    const NODE_WIDTH = 160
    const NODE_HEIGHT = 60 // approx
    const newPos = { x: center.x, y: center.y }

    const currentNodes = getNodes()
    const overlapping = currentNodes.filter(n => {
      const dx = Math.abs(n.position.x - newPos.x)
      const dy = Math.abs(n.position.y - newPos.y)
      return dx < NODE_WIDTH && dy < NODE_HEIGHT
    })

    const events: TGraphEvent[] = []

    if (overlapping.length > 0) {
      // Nudge overlapping nodes away
      overlapping.forEach(n => {
        // Simple heuristic: push away from center of new node
        let dx = n.position.x - newPos.x
        let dy = n.position.y - newPos.y
        if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) dx = 10 // avoid div by zero

        // Normalize and push
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const pushX = (dx / dist) * (NODE_WIDTH * 0.8)
        const pushY = (dy / dist) * (NODE_HEIGHT * 0.8)

        events.push(newEvent('move_node', {
          id: n.id,
          position: { x: n.position.x + pushX, y: n.position.y + pushY }
        }))
      })
    }

    const n: TGraphNode = {
      id: cryptoRandomId(),
      type: kind as any,
      label: typeDef?.label || kind,
      position: newPos,
      data: {
        description: '',
        // Don't copy type colors - let nodes inherit from type definition
      } as any
    }

    events.push(newEvent('add_node', { node: n }))
    pushEvent(events)
  }

  async function doLayout() {
    const layoutConfig = doc.configuration?.layout || {}
    const pos = await elkLayout(current, layoutConfig)
    pushEvent(newEvent('bulk_update_positions', { positions: pos }))
  }

  const undo = () => setCursor(c => Math.max(0, c - 1))
  const redo = () => setCursor(c => Math.min(((doc as any).events?.length ?? 0), c + 1))
  const purge = () => { setDoc({ ...doc, snapshot: current, events: [] }); setCursor(0); setLastSavedCursor(0) }

  // Generic export handler for any plugin
  const handleExport = async (format: string) => {
    const plugin = pluginRegistry.getExportPlugin(format)
    if (!plugin) {
      alert(`Export plugin for format '${format}' not found`)
      return
    }

    try {
      const exported = await plugin.export(doc, DEFAULT_CONFIG)
      const filename = `orchestrator${plugin.extension}`
      download(filename, exported)

      // Update saved cursor for JSON format
      if (format === 'json') {
        setLastSavedCursor(cursor)
      }
    } catch (e) {
      alert(`Export failed: ${(e as Error).message}`)
    }
  }

  // Generic import handler for any plugin
  const handleImport = async (format: string, file: File) => {
    const plugin = pluginRegistry.getImportPlugin(format)
    if (!plugin) {
      alert(`Import plugin for format '${format}' not found`)
      return
    }

    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const content = String(reader.result)
        const parsed = await plugin.import(content)
        setDoc(parsed)
        const len = (parsed as any).events?.length ?? 0
        setCursor(len)
        setLastSavedCursor(len)
      } catch (e) {
        alert(`Import failed: ${(e as Error).message}`)
      }
    }
    reader.readAsText(file)
  }

  // Legacy handlers (for backward compatibility during transition)
  const exportJSON = async () => handleExport('json')
  const exportSnapshot = async () => handleExport('snapshot')
  async function importJSON(file: File) { return handleImport('json', file) }

  function onDeleteSelection() {
    const selectedNodes = nodes.filter(n => n.selected).map(n => n.id)
    const selectedEdges = edges.filter(e => e.selected).map(e => e.id)
    const events: TGraphEvent[] = []
    selectedEdges.forEach(id => events.push(newEvent('remove_edge', { id })))
    selectedNodes.forEach(id => events.push(newEvent('remove_node', { id })))
    pushEvent(events)
  }

  function connectFromSelected() {
    const sel = nodes.filter(n => n.selected)
    if (sel.length === 2) {
      pushEvent(newEvent('add_edge', { edge: { id: cryptoRandomId(), source: sel[0].id, target: sel[1].id, style: { animated: true } } }))
    } else {
      alert('Select exactly two nodes to connect.')
    }
  }

  // Shared logic for link mode node selection (used by both desktop click and mobile tap)
  const handleLinkModeNodeSelect = useCallback((nodeId: string) => {
    if (!linkModeFirstNode) {
      // First node selected in link mode
      setLinkModeFirstNode(nodeId)
      setNodes(nodes => nodes.map(n => ({
        ...n,
        selected: n.id === nodeId
      })))
    } else if (linkModeFirstNode === nodeId) {
      // Clicked/tapped same node, deselect
      setLinkModeFirstNode(null)
      setNodes(nodes => nodes.map(n => ({
        ...n,
        selected: false
      })))
    } else {
      // Second node selected, create connection
      pushEvent(newEvent('add_edge', {
        edge: {
          id: cryptoRandomId(),
          source: linkModeFirstNode,
          target: nodeId,
          style: { animated: true }
        }
      }))
      // Reset link mode
      setLinkMode(false)
      setLinkModeFirstNode(null)
      setNodes(nodes => nodes.map(n => ({
        ...n,
        selected: false
      })))
    }
  }, [linkModeFirstNode, pushEvent, setNodes])

  const handleNodeClick: NodeMouseHandler = useCallback((event, node) => {
    if (linkMode) {
      handleLinkModeNodeSelect(node.id)
    }
  }, [linkMode, handleLinkModeNodeSelect])

  // Handle long-press on node to activate link mode
  const handleNodeLongPress = useCallback((nodeId: string) => {
    if (!linkMode) {
      // Activate link mode and select this node as first
      setLinkMode(true)
      setLinkModeFirstNode(nodeId)
      setNodes(nodes => nodes.map(n => ({
        ...n,
        selected: n.id === nodeId
      })))
    }
  }, [linkMode, setNodes])

  useEffect(() => {
    handleNodeLongPressRef.current = handleNodeLongPress
  }, [handleNodeLongPress])

  // Handle tap on node when in link mode (for mobile)
  const handleLinkModeTap = useCallback((nodeId: string) => {
    handleLinkModeNodeSelect(nodeId)
  }, [handleLinkModeNodeSelect])

  useEffect(() => {
    handleLinkModeTapRef.current = handleLinkModeTap
  }, [handleLinkModeTap])

  // Handle button click to start link mode (desktop/mobile)
  const handleStartLinkMode = useCallback((nodeId: string) => {
    // Activate link mode and select this node as first
    setLinkMode(true)
    setLinkModeFirstNode(nodeId)
    setNodes(nodes => nodes.map(n => ({
      ...n,
      selected: n.id === nodeId
    })))
  }, [setNodes])

  useEffect(() => {
    handleStartLinkModeRef.current = handleStartLinkMode
  }, [handleStartLinkMode])

  // Handle Escape key to cancel link mode
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && linkMode) {
        setLinkMode(false)
        setLinkModeFirstNode(null)
        setNodes(nodes => nodes.map(n => ({
          ...n,
          selected: false
        })))
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [linkMode, setNodes])

  // Handle pane click to cancel link mode
  const handlePaneClick = useCallback(() => {
    if (linkMode) {
      setLinkMode(false)
      setLinkModeFirstNode(null)
      setNodes(nodes => nodes.map(n => ({
        ...n,
        selected: false
      })))
    }
  }, [linkMode, setNodes])

  const unsavedCount = cursor - lastSavedCursor

  return (
    <div className="app">
      {recoveryState && (
        <RecoveryAlert
          unsavedCount={recoveryState.count}
          onDiscard={() => {
            setRecoveryState(null)
            localStorage.removeItem('diagram-manager.doc')
          }}
          onRecover={() => {
            setDoc(recoveryState.doc)
            setCursor((recoveryState.doc as any).events?.length ?? 0)
            setRecoveryState(null)
          }}
        />
      )}

      {showEventLog && (
        <EventLogViewer
          events={(doc as any).events || []}
          onClose={() => setShowEventLog(false)}
          onRestore={(index) => {
            setCursor(index)
            setShowEventLog(false)
          }}
        />
      )}

      {activeNodeDetails && (
        <NodeDetailsModal
          title={activeNodeDetails.label}
          content={(activeNodeDetails.data as any).description || '*No description provided*'}
          onClose={() => setActiveNodeDetails(null)}
        />
      )}

      <div className="main-content">
        <TopMenu
          onLayout={doLayout}
          onFit={fit}
          onAddNode={addNode}
          onDelete={onDeleteSelection}
          onConnect={connectFromSelected}
          onUndo={undo}
          onRedo={redo}
          onPurge={purge}
          onExportJSON={exportJSON}
          onExportSnapshot={exportSnapshot}
          onImportJSON={(f: File) => importJSON(f)}
          onShowHistory={() => setShowEventLog(true)}
          unsavedCount={unsavedCount}
          selectionCount={selectionCount}
          showMinimap={showMinimap}
          onToggleMinimap={() => setShowMinimap(s => !s)}
          availableTypes={doc.configuration?.nodeTypes || []}

          // Plugin support
          exportPlugins={pluginRegistry.getAllExportPlugins()}
          importPlugins={pluginRegistry.getAllImportPlugins()}
          onExport={handleExport}
          onImport={handleImport}

          // Theme and appearance
          theme={doc.theme}
          onThemeChange={(theme) => setDoc(d => ({ ...d, theme }))}
          background={doc.configuration?.appearance?.background || 'dots'}
          onBackgroundChange={(bg) => setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              appearance: { ...d.configuration?.appearance, background: bg }
            }
          }))}
          mermaidTheme={doc.configuration?.appearance?.mermaidTheme || 'default'}
          onMermaidThemeChange={(theme) => setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              appearance: { ...d.configuration?.appearance, mermaidTheme: theme }
            }
          }))}

          // Layout settings
          layoutAlgorithm={doc.configuration?.layout?.algorithm || 'layered'}
          onLayoutAlgorithmChange={(algo) => setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              layout: { ...d.configuration?.layout, algorithm: algo }
            }
          }))}
          layoutDirection={doc.configuration?.layout?.direction || 'RIGHT'}
          onLayoutDirectionChange={(dir) => setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              layout: { ...d.configuration?.layout, direction: dir }
            }
          }))}
          edgeRouting={doc.configuration?.layout?.edgeRouting || 'ORTHOGONAL'}
          onEdgeRoutingChange={(routing) => setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              layout: { ...d.configuration?.layout, edgeRouting: routing }
            }
          }))}
          nodeSpacing={doc.configuration?.layout?.nodeSpacing || 80}
          onNodeSpacingChange={(spacing) => setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              layout: { ...d.configuration?.layout, nodeSpacing: spacing }
            }
          }))}
          layerSpacing={doc.configuration?.layout?.layerSpacing || 100}
          onLayerSpacingChange={(spacing) => setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              layout: { ...d.configuration?.layout, layerSpacing: spacing }
            }
          }))}
          nodeCount={current.nodes.length}

          // Menu state callback
          onMenuStateChange={setIsTopMenuOpen}
        />

        <div className="canvas-container" title="Tip: Use Import JSON to load your orchestrator file">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={undefined} // Disable default drag-to-connect (not mobile-friendly)
            onNodeClick={handleNodeClick}
            onPaneClick={handlePaneClick}
            onNodeDragStop={(_, node) => {
              pushEvent(newEvent('move_node', { id: node.id, position: node.position }))
            }}
            className={linkMode ? 'linking-mode' : ''}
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
          onAddNode={addNode}
          onDeleteSelected={onDeleteSelection}
          onConnect={connectFromSelected}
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
        onAddNode={addNode}
        onDeleteSelected={onDeleteSelection}
        selectionCount={selectionCount}
        panelMode={mobilePanelMode}
        onPanelModeChange={setMobilePanelMode}
      />

      <RightPanel
        doc={doc}
        onTitleChange={useCallback((t: string) => setDoc(d => ({ ...d, title: t })), [])}
        nodes={nodes}
        edges={edges}
        onNodeChange={useCallback((id: string, patch: Partial<TGraphNode>) => pushEvent(newEvent('update_node', { id, patch })), [pushEvent])}
        onEdgeChange={useCallback((id: string, patch: Partial<TGraphEdge>) => pushEvent(newEvent('update_edge', { id, patch })), [pushEvent])}
        panelMode={mobilePanelMode}
        onPanelModeChange={setMobilePanelMode}
        desktopPanelMode={desktopPanelMode}
        onDesktopPanelModeChange={setDesktopPanelMode}
        onAddType={useCallback((t: any) => {
          setDoc(d => {
            const existing = d.configuration?.nodeTypes || []
            const index = existing.findIndex(x => x.type === t.type)
            const newTypes = index >= 0
              ? existing.map((x, i) => i === index ? t : x)
              : [...existing, t]

            return {
              ...d,
              configuration: {
                ...d.configuration,
                nodeTypes: newTypes
              }
            }
          })
        }, [])}
        onDeleteType={useCallback((typeId: string) => {
          setDoc(d => ({
            ...d,
            configuration: {
              ...d.configuration,
              nodeTypes: (d.configuration?.nodeTypes || []).filter(t => t.type !== typeId)
            }
          }))
        }, [])}
      />
    </div>
  )
}



function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  a.click()
}
