import { useCallback } from 'react'

import { GraphDoc } from '../../core/graphSchema'
import { pluginRegistry } from '../../core/plugins'
import { documentRegistry } from '../../modules/diagram/application/services/DocumentRegistryService'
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
 * Custom hook for import handlers (JSON, plugins)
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
            const dto = JSON.parse(e.target?.result as string) as unknown
            const validated = GraphDoc.parse(dto)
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
          const dto = await plugin.import(content)
          const validated = GraphDoc.parse(dto)
          const restored = GraphDocumentMapper.toDomain(validated)

          const success = await replaceDocument(restored)
          if (!success) {
            console.error(`Import failed: Could not save diagram`)
          } else {
            // Register in the lightweight registry so it appears in "My Diagrams"
            documentRegistry.register({
              id: restored.id.toString(),
              title: restored.title || 'Imported Diagram',
              lastModified: Date.now(),
            })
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
