import { useCallback } from 'react'

import { loadGraphDocFromJson } from '../../core/document'
import { GraphDoc } from '../../core/graphSchema'
import { pluginRegistry } from '../../core/plugins/registry'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseImportHandlersOptions {
  replaceDocument: (doc: GraphDocument) => Promise<boolean>
  onImportSuccess?: () => void
}

export interface UseImportHandlersReturn {
  handleImportJSON: (file: File) => Promise<void>
  handlePluginImport: (format: string, file: File) => void
}

/**
 * Custom hook for import handlers (Typograph documents, plugins)
 */
export function useImportHandlers({
  replaceDocument,
  onImportSuccess,
}: UseImportHandlersOptions): UseImportHandlersReturn {
  const handleImportJSON = useCallback(
    (file: File): Promise<void> => {
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onload = async (e) => {
          try {
            const raw = JSON.parse(e.target?.result as string) as unknown
            const validated = loadGraphDocFromJson(raw)
            const restored = GraphDocumentMapper.toDomain(validated)

            const success = await replaceDocument(restored)
            if (!success) {
              console.error('Failed to import diagram')
            } else {
              onImportSuccess?.()
            }
          } catch (err) {
            console.error('Import failed:', err)
          }
          resolve()
        }
        reader.readAsText(file)
      })
    },
    [replaceDocument, onImportSuccess]
  )

  const handlePluginImport = useCallback(
    (format: string, file: File) => {
      const plugin = pluginRegistry.getImportPlugin(format)
      if (!plugin) return

      const reader = new FileReader()
      reader.onload = async (e) => {
        try {
          const content = e.target?.result as string
          // Import plugins (including JsonImportPlugin) return a runtime graph document.
          const dto = await plugin.import(content)
          const validated = GraphDoc.parse(dto)
          const restored = GraphDocumentMapper.toDomain(validated)

          const success = await replaceDocument(restored)
          if (!success) {
            console.error(`Import failed: Could not save diagram`)
          } else {
            onImportSuccess?.()
          }
        } catch (err) {
          console.error(`Import failed for ${format}:`, err)
        }
      }
      reader.readAsText(file)
    },
    [replaceDocument, onImportSuccess]
  )

  return {
    handleImportJSON,
    handlePluginImport,
  }
}
