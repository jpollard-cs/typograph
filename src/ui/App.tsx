import { useCallback, useEffect, useMemo, useState } from 'react'
import { ReactFlow, Background, Controls, MiniMap, ReactFlowProvider, useEdgesState, useNodesState } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { BoxNode } from '../nodes/BoxNode'
import type { TGraphDoc, TGraphState, TGraphEvent, TGraphNode, TGraphEdge } from '../core/graphSchema'
import { GraphDoc } from '../core/graphSchema'
import { applyEvent, replay, newEvent, cryptoRandomId } from '../core/history'
import { elkLayout } from '../core/elkLayout'

const NODE_TYPES = { box: BoxNode }

const DEFAULT_DOC: TGraphDoc = {
  kind: 'orchestrator.graph',
  version: '1.0.0',
  title: 'Orchestrator Diagram',
  theme: 'neutral',
  snapshot: { nodes: [], edges: [] },
  events: []
}

function migrateToDoc(raw: any): TGraphDoc {
  if (raw && raw.kind === 'orchestrator.graph') return GraphDoc.parse(raw)
  if (raw && Array.isArray(raw.nodes) && Array.isArray(raw.edges)) {
    return { kind:'orchestrator.graph', version:'1.0.0', title: raw.title || 'Orchestrator Diagram', theme:'neutral', snapshot:{ nodes: raw.nodes, edges: raw.edges }, events: [] }
  }
  if (raw && raw.snapshot && Array.isArray(raw.snapshot.nodes) && Array.isArray(raw.snapshot.edges)) {
    return { kind:'orchestrator.graph', version: raw.version || '1.0.0', title: raw.title || 'Orchestrator Diagram', theme: raw.theme || 'neutral', snapshot: raw.snapshot, events: Array.isArray(raw.events) ? raw.events : [] }
  }
  return DEFAULT_DOC
}

export default function App(){
  return (
    <ReactFlowProvider>
      <Shell />
    </ReactFlowProvider>
  )
}

function Shell(){
  const [doc, setDoc] = useState<TGraphDoc>(() => {
    const saved = localStorage.getItem('diagram-manager.doc')
    if (saved) {
      try { return migrateToDoc(JSON.parse(saved)) } catch {}
    }
    return DEFAULT_DOC
  })
  const [cursor, setCursor] = useState<number>(() => (doc as any).events?.length ?? 0)

  const current = useMemo<TGraphState>(() => replay(doc, Math.min(cursor, (doc as any).events?.length ?? 0)), [doc, cursor])

  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])

  // helper to convert to RF nodes/edges including addNeighbor function
  const toRFNode = useCallback((n: TGraphNode) => ({
    id: n.id,
    type: 'box' as const,
    position: n.position,
    data: { 
      label: n.label, 
      description: (n as any).data?.description,
      kind: n.type,
      bgColor: (n as any).data?.bgColor,
      textColor: (n as any).data?.textColor,
      addNeighbor,
      id: n.id,
    }
  }), [/* addNeighbor later bound */])

  const toRFEdge = useCallback((e: TGraphEdge) => ({
    id: e.id, source: e.source, target: e.target, label: e.label ?? '',
    animated: e.style?.animated ?? true,
    style: { strokeDasharray: e.style?.dashed ? '6 4' : undefined, stroke: e.style?.color || 'var(--accent)', strokeWidth: e.style?.width }
  }), [])

  // initial sync and on current replay change
  useEffect(() => {
    setNodes(current.nodes.map(toRFNode))
    setEdges(current.edges.map(toRFEdge))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current])

  // persist
  useEffect(() => {
    localStorage.setItem('diagram-manager.doc', JSON.stringify(doc))
  }, [doc])

  const pushEvent = useCallback((ev: TGraphEvent) => {
    const newDoc = { ...doc, events: [...((doc as any).events || []).slice(0, cursor), ev] }
    setDoc(newDoc)
    setCursor(c => c + 1)

    // apply incrementally for snappy UI
    const next = applyEvent(current, ev)
    setNodes(next.nodes.map(toRFNode))
    setEdges(next.edges.map(toRFEdge))
  }, [doc, cursor, current, toRFNode, toRFEdge])

  const onConnect = useCallback((params:any) => {
    const edge: TGraphEdge = { id: cryptoRandomId(), source: params.source, target: params.target, label: '', style: { animated: true }, data: {} as any }
    pushEvent(newEvent('add_edge', { edge }))
  }, [pushEvent])

  function addNode(kind: string){
    const n: TGraphNode = { id: cryptoRandomId(), type: kind as any, label: labelFor(kind), position: { x: 100, y: 100 }, data: { description: '' } as any }
    pushEvent(newEvent('add_node', { node: n }))
  }

  async function doLayout(){
    const pos = await elkLayout(current)
    pushEvent(newEvent('bulk_update_positions', { positions: pos }))
  }

  const undo = () => setCursor(c => Math.max(0, c-1))
  const redo = () => setCursor(c => Math.min(((doc as any).events?.length ?? 0), c+1))
  const purge = () => { setDoc({ ...doc, snapshot: current, events: [] }); setCursor(0) }

  const exportJSON = () => download('orchestrator.json', JSON.stringify(doc, null, 2))
  const exportSnapshot = () => download('orchestrator.snapshot.json', JSON.stringify({ ...doc, events: [], snapshot: current }, null, 2))

  function importJSON(file: File){
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result))
        const parsed = migrateToDoc(raw)
        setDoc(parsed)
        setCursor(((parsed as any).events?.length) ?? 0)
      } catch (e) {
        alert('Invalid file: ' + (e as Error).message)
      }
    }
    reader.readAsText(file)
  }

  function onDeleteSelection(){
    const selectedNodes = nodes.filter(n => n.selected).map(n => n.id)
    const selectedEdges = edges.filter(e => e.selected).map(e => e.id)
    selectedEdges.forEach(id => pushEvent(newEvent('remove_edge', { id })))
    selectedNodes.forEach(id => pushEvent(newEvent('remove_node', { id })))
  }

  function connectFromSelected(){
    const sel = nodes.filter(n => n.selected)
    if (sel.length === 2){
      pushEvent(newEvent('add_edge', { edge: { id: cryptoRandomId(), source: sel[0].id, target: sel[1].id, style: { animated: true } } }))
    } else {
      alert('Select exactly two nodes to connect.')
    }
  }

  function fit(){
    document.querySelector('.react-flow__controls-fitview')?.dispatchEvent(new MouseEvent('click', { bubbles:true }))
  }

  function addNeighbor(kind: string, fromId: string, side: 'left'|'right'|'top'|'bottom'){
    const base = current.nodes.find(n => n.id === fromId)
    const offset = 260
    let dx = 0, dy = 0
    if (side === 'right') dx = offset
    if (side === 'left') dx = -offset
    if (side === 'top') dy = -offset
    if (side === 'bottom') dy = offset

    const n: TGraphNode = {
      id: cryptoRandomId(),
      type: kind as any,
      label: labelFor(kind),
      position: { x: (base?.position.x ?? 0) + dx, y: (base?.position.y ?? 0) + dy },
      data: { description: '' } as any
    }
    pushEvent(newEvent('add_node', { node: n }))
    const source = (side === 'left' || side === 'top') ? n.id : fromId
    const target = (side === 'left' || side === 'top') ? fromId : n.id
    pushEvent(newEvent('add_edge', { edge: { id: cryptoRandomId(), source, target, style: { animated: true } } }))
  }

  return (
    <div className="app">
      <div>
        <div className="toolbar">
          <button onClick={doLayout}>Auto Layout (ELK)</button>
          <button onClick={fit}>Fit</button>
          <button onClick={() => addNode('agent')}>Add Agent</button>
          <button onClick={() => addNode('service')}>Add Service</button>
          <button onClick={() => addNode('tool')}>Add Tool</button>
          <button onClick={() => addNode('repo')}>Add Repo</button>
          <button onClick={() => addNode('queue')}>Add Queue</button>
          <button onClick={() => addNode('storage')}>Add Storage</button>
          <button onClick={() => addNode('domain')}>Add Domain</button>
          <button onClick={() => addNode('eventbus')}>Add EventBus</button>
          <button onClick={onDeleteSelection}>Delete Selection</button>
          <button onClick={connectFromSelected}>Connect from Selected</button>
          <button onClick={undo}>Undo</button>
          <button onClick={redo}>Redo</button>
          <button onClick={purge}>Purge Event Log</button>
          <button onClick={exportJSON}>Export JSON</button>
          <button onClick={exportSnapshot}>Export Snapshot</button>
          <label>
            Import JSON
            <input type="file" accept="application/json" style={{ display:'none' }}
              onChange={e => { const f = e.target.files?.[0]; if (f) importJSON(f) }}
            />
          </label>
        </div>

        <div style={{ height: 'calc(100% - 56px)' }} title="Tip: Use Import JSON to load your orchestrator file">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={() => {}}
            fitView
            nodeTypes={NODE_TYPES}
            defaultEdgeOptions={{ animated: true }}
          >
            <Background />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>
      </div>

      <div className="right">
        <h3>Orchestrator Doc</h3>
        <div className="section">
          <label>Title<br/>
            <input
              value={doc.title}
              onChange={e => setDoc({ ...doc, title: e.target.value })}
            />
          </label>
        </div>

        <div className="section">
          <h3>Selection</h3>
          <SelectionEditor
            nodes={nodes}
            onChange={(id, patch) => pushEvent(newEvent('update_node', { id, patch }))}
          />
          <div style={{ height: 10 }} />
          <EdgeSelectionEditor
            edges={edges}
            onEdgeChange={(id, patch) => pushEvent(newEvent('update_edge', { id, patch }))}
          />
        </div>
      </div>
    </div>
  )
}

function SelectionEditor({ nodes, onChange }:{ nodes:any[], onChange:(id:string, patch:Partial<TGraphNode>)=>void }){
  const n = nodes.find(n => n.selected)
  if (!n) return <div>No node selected</div>
  const bg = (n.data.bgColor) || ''
  const tc = (n.data.textColor) || ''
  return (
    <div>
      <div>ID: <code>{n.id}</code></div>
      <div style={{ marginTop: 6 }}>
        <label>Label<br/>
          <input value={n.data.label} onChange={e => onChange(n.id, { label: e.target.value, data: { ...n.data, label: e.target.value } as any })} />
        </label>
      </div>
      <div style={{ marginTop: 6 }}>
        <label>Description<br/>
          <textarea value={n.data.description ?? ''} onChange={e => onChange(n.id, { data: { ...n.data, description: e.target.value } as any })} />
        </label>
      </div>
      <div style={{ marginTop: 6, display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
        <label>BG Color<br/><input type="color" value={bg || '#ffffff'} onChange={e => onChange(n.id, { data: { ...n.data, bgColor: e.target.value } as any })} /></label>
        <label>Text Color<br/><input type="color" value={tc || '#111111'} onChange={e => onChange(n.id, { data: { ...n.data, textColor: e.target.value } as any })} /></label>
      </div>
    </div>
  )
}

function EdgeSelectionEditor({ edges, onEdgeChange }:{ edges:any[], onEdgeChange:(id:string, patch:Partial<TGraphEdge>)=>void }){
  const e = edges.find(e => e.selected)
  if (!e) return <div>No edge selected</div>
  const color = (e.style?.stroke) || '#667085'
  const width = (e.style?.strokeWidth) || 2
  const dashed = !!(e.style && e.style.strokeDasharray)
  return (
    <div>
      <div>ID: <code>{e.id}</code></div>
      <div style={{ marginTop: 6 }}>
        <label>Label<br/>
          <input value={e.label ?? ''} onChange={ev => onEdgeChange(e.id, { label: ev.target.value } as any)} />
        </label>
      </div>
      <div style={{ marginTop: 6, display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
        <label>Color<br/><input type="color" value={color} onChange={ev => onEdgeChange(e.id, { style: { ...(e.style||{}), color: ev.target.value } } as any)} /></label>
        <label>Width<br/><input type="number" min={1} max={8} value={width} onChange={ev => onEdgeChange(e.id, { style: { ...(e.style||{}), width: Number(ev.target.value) } } as any)} /></label>
        <label><input type="checkbox" checked={dashed} onChange={ev => onEdgeChange(e.id, { style: { ...(e.style||{}), dashed: ev.target.checked } } as any)} /> Dashed</label>
        <label><input type="checkbox" checked={true} onChange={() => {}} disabled /> Animated (default)</label>
      </div>
    </div>
  )
}

function labelFor(kind: string){
  switch(kind){
    case 'agent': return 'Orchestrator'
    case 'service': return 'Service'
    case 'tool': return 'Tool'
    case 'repo': return 'Repository'
    case 'queue': return 'Message Queue'
    case 'storage': return 'Vector Store'
    case 'domain': return 'Domain Service'
    case 'eventbus': return 'Event Bus'
    default: return 'Node'
  }
}

function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  a.click()
}
