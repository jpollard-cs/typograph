import {
  ReactFlowProvider,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type OnNodeDrag,
} from '@xyflow/react'
import { Download } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { toViewerElements } from './toViewerElements'
import { applyThemeToDOM, resolveMermaidAppearanceConfig } from '../../core/themeUtils'
import { NodeDetailsModal } from '../NodeDetailsModal'
import { GraphCanvas } from '../shell/GraphCanvas'

import type { TTypographDocument } from '../../core/document'
import type { AppNode } from '../../types/reactflow'

interface PortableViewerProps {
  document: TTypographDocument
  runtimeVersion: string
  sourceJson: string
}

const ignoreNodeDrag: OnNodeDrag<AppNode> = () => undefined

function downloadName(title: string | undefined): string {
  const stem = (title ?? 'diagram')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return `${stem || 'diagram'}.typograph.json`
}

function ViewerCanvas({ document: canonical, runtimeVersion, sourceJson }: PortableViewerProps) {
  const initial = useMemo(() => toViewerElements(canonical), [canonical])
  const [nodes, , onNodesChange] = useNodesState(initial.nodes)
  const [edges, , onEdgesChange] = useEdgesState(initial.edges)
  const { fitView } = useReactFlow()
  const nodesInitialized = useNodesInitialized()
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const theme = canonical.theme === 'tron-music' ? 'tron' : (canonical.theme ?? 'neutral')
  const selectedNode = useMemo(
    () => canonical.snapshot.nodes.find((node) => node.id === selectedNodeId),
    [canonical.snapshot.nodes, selectedNodeId]
  )
  const mermaid = useMemo(
    () =>
      resolveMermaidAppearanceConfig(theme, {
        mermaidTheme: canonical.configuration.appearance?.mermaidTheme,
        mermaidThemeVariables: canonical.configuration.appearance?.mermaidThemeVariables,
      }),
    [
      canonical.configuration.appearance?.mermaidTheme,
      canonical.configuration.appearance?.mermaidThemeVariables,
      theme,
    ]
  )

  useEffect(() => {
    applyThemeToDOM(theme)
    document.body.dataset.typographRuntime = 'ejected-viewer'
  }, [theme])

  useEffect(() => {
    if (nodes.length === 0 || !nodesInitialized) return
    const frame = requestAnimationFrame(() => {
      void fitView({ duration: 0, maxZoom: 1.5, padding: 0.2 })
    })
    return () => cancelAnimationFrame(frame)
  }, [fitView, nodes.length, nodesInitialized])

  const downloadSource = () => {
    const blob = new Blob([sourceJson], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = downloadName(canonical.title)
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <main className="portable-viewer" data-testid="portable-viewer">
      <header className="portable-viewer-header">
        <div className="portable-viewer-title-group">
          <h1>{canonical.title ?? 'Untitled diagram'}</h1>
          <span>Typograph {runtimeVersion} / Read only</span>
        </div>
        <button
          className="portable-viewer-icon-button"
          type="button"
          aria-label="Download Typograph JSON"
          title="Download Typograph JSON"
          onClick={downloadSource}
        >
          <Download aria-hidden="true" size={18} />
        </button>
      </header>
      <div className={`canvas-container ${theme === 'tron' ? 'tron-theme' : ''}`}>
        <GraphCanvas
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStart={ignoreNodeDrag}
          onNodeDrag={ignoreNodeDrag}
          onNodeDragStop={ignoreNodeDrag}
          onNodeClick={(_event, node) => setSelectedNodeId(node.id)}
          showMinimap={nodes.length > 1}
          background={canonical.configuration.appearance?.background ?? 'dots'}
          preventBrowserZoom={true}
          readOnly={true}
        />
      </div>
      {selectedNode?.data.description && (
        <NodeDetailsModal
          content={selectedNode.data.description}
          title={selectedNode.label}
          mermaidTheme={mermaid.theme}
          mermaidThemeVariables={mermaid.themeVariables}
          mermaidDarkMode={mermaid.darkMode}
          onClose={() => setSelectedNodeId(null)}
        />
      )}
    </main>
  )
}

export function PortableViewer(props: PortableViewerProps) {
  return (
    <ReactFlowProvider>
      <ViewerCanvas {...props} />
    </ReactFlowProvider>
  )
}
