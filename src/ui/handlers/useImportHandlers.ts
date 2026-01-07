import { useCallback } from 'react'

import { GraphDoc } from '../../core/graphSchema'
import { pluginRegistry } from '../../core/plugins'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseImportHandlersOptions {
  domainReplaceDocument: (doc: GraphDocument) => Promise<boolean>
}

export interface UseImportHandlersReturn {
  handleImportJSON: (file: File) => Promise<void>
  handlePluginImport: (format: string, file: File) => void
}

/**
 * Custom hook for import handlers (JSON, plugins)
 */
export function useImportHandlers({
  domainReplaceDocument,
}: UseImportHandlersOptions): UseImportHandlersReturn {
  const handleImportJSON = useCallback(
    (file: File) => {
      return new Promise<void>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = async (e) => {
          try {
            const dto = JSON.parse(e.target?.result as string) as unknown
            const validated = GraphDoc.parse(dto)
            const restored = GraphDocumentMapper.toDomain(validated)

            const success = await domainReplaceDocument(restored)
            if (!success) {
              alert('Failed to import diagram')
            }
            resolve()
          } catch (err) {
            console.error('Import failed:', err)
            alert('Failed to import: Invalid JSON format')
            resolve() // Resolve even on error to finish the action
          }
        }
        reader.onerror = () => {
          reject(new Error('File reading failed'))
        }
        reader.readAsText(file)
      })
    },
    [domainReplaceDocument]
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

          const success = await domainReplaceDocument(restored)
          if (!success) {
            alert(`Import failed: Could not save diagram`)
          }
        } catch (err: unknown) {
          console.error(`Import failed for ${format}:`, err)
          const message = err instanceof Error ? err.message : 'Unknown error'
          alert(`Import failed: ${message}`)
        }
      }
      reader.readAsText(file)
    },
    [domainReplaceDocument]
  )

  return {
    handleImportJSON,
    handlePluginImport,
  }
}
