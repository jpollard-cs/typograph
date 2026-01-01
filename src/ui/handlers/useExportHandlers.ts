import { useCallback } from 'react'

import { DEFAULT_CONFIG } from '../../core/config'
import { pluginRegistry } from '../../core/plugins'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseExportHandlersOptions {
  doc: GraphDocument | null
  rfNodes: any[]
  rfEdges: any[]
}

export interface UseExportHandlersReturn {
  handleExportJSON: () => void
  handleExportSnapshot: () => void
  handlePluginExport: (format: string) => Promise<void>
}

function download(name: string, text: string) {
  const a = document.createElement('a')
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 100)
}

function generateHTMLSnapshot(doc: GraphDocument, nodes: any[], edges: any[]): string {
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

/**
 * Custom hook for export handlers (JSON, HTML, plugins)
 */
export function useExportHandlers({
  doc,
  rfNodes,
  rfEdges,
}: UseExportHandlersOptions): UseExportHandlersReturn {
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

  return {
    handleExportJSON,
    handleExportSnapshot,
    handlePluginExport,
  }
}
