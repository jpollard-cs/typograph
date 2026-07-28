import { useCallback } from 'react'

import { DEFAULT_CONFIG } from '../../core/config'
import { exportGraphDocAsTypographDocument } from '../../core/document'
import { pluginRegistry } from '../../core/plugins/registry'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseExportHandlersOptions {
  doc: GraphDocument | null
  rfNodes?: unknown[]
  rfEdges?: unknown[]
}

export interface UseExportHandlersReturn {
  handleExportJSON: () => void
  handleExportSnapshot: () => Promise<void>
  handlePluginExport: (format: string) => Promise<void>
}

const EXPORT_CREATED_WITH = '0.1.0'

function download(name: string, text: string) {
  const a = document.createElement('a')
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 100)
}

/**
 * Custom hook for export handlers (Typograph document, HTML, plugins)
 */
export function useExportHandlers({ doc }: UseExportHandlersOptions): UseExportHandlersReturn {
  const handlePluginExport = useCallback(
    async (format: string) => {
      if (!doc) return
      const plugin = pluginRegistry.getExportPlugin(format)
      if (!plugin) return

      try {
        const config = doc.configuration || DEFAULT_CONFIG
        // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-argument
        const output = await plugin.export(GraphDocumentMapper.toDTO(doc), config as any)
        download(`diagram-${Date.now()}${plugin.extension}`, output)
      } catch (err) {
        console.error(`Export failed for ${format}:`, err)
        const message = err instanceof Error ? err.message : String(err)
        alert(`Export failed: ${message}`)
      }
    },
    [doc]
  )

  const handleExportJSON = useCallback(() => {
    if (!doc) return
    try {
      const dto = GraphDocumentMapper.toDTO(doc)
      const json = exportGraphDocAsTypographDocument(dto, { createdWith: EXPORT_CREATED_WITH })
      download(`diagram-${Date.now()}.typograph.json`, json)
    } catch (err) {
      console.error('Export failed:', err)
      alert('Failed to export Typograph document')
    }
  }, [doc])

  const handleExportSnapshot = useCallback(async () => {
    if (!doc) return
    await handlePluginExport('html')
  }, [doc, handlePluginExport])

  return {
    handleExportJSON,
    handleExportSnapshot,
    handlePluginExport,
  }
}
