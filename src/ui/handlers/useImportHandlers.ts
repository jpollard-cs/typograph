import { useCallback } from 'react'

import { GraphDoc } from '../../core/graphSchema'
import { pluginRegistry } from '../../core/plugins/registry'
import {
  directoryHandleToFolderEntry,
  pickTypographOpenFiles,
  scanTypographFolderTree,
  supportsDirectoryPicker,
  type ScannedFolderFile,
  type TypePackFilePayload,
} from '../../core/typeSystem'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import {
  openTypographDocumentWithPackPayloads,
  openTypographFiles,
  reportTypePackDiagnostics,
} from '../open/openTypographFiles'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseImportHandlersOptions {
  replaceDocument: (doc: GraphDocument) => Promise<boolean>
  onImportSuccess?: () => void
  onChooseDiagram?: (paths: string[]) => Promise<string | null>
}

export interface UseImportHandlersReturn {
  handleImportJSON: (files: File | File[] | FileList) => Promise<void>
  handlePluginImport: (format: string, file: File | File[] | FileList) => void
  handleOpenTypographDocument: () => Promise<void>
  handleOpenTypographFolder: () => Promise<void>
  supportsFolderOpen: boolean
}

function toFileArray(input: File | File[] | FileList): File[] {
  if (Array.isArray(input)) return input
  if (typeof FileList !== 'undefined' && input instanceof FileList) {
    return Array.from(input)
  }
  if (typeof File !== 'undefined' && input instanceof File) {
    return [input]
  }
  return Array.from(input as FileList)
}

async function scannedFileToPackPayload(entry: ScannedFolderFile): Promise<TypePackFilePayload> {
  const file = await entry.getFile()
  const buffer = await file.arrayBuffer()
  return {
    source: entry.relativePath,
    bytes: new Uint8Array(buffer),
  }
}

/**
 * Custom hook for import handlers (Typograph documents, type packs, plugins)
 */
export function useImportHandlers({
  replaceDocument,
  onImportSuccess,
  onChooseDiagram,
}: UseImportHandlersOptions): UseImportHandlersReturn {
  const commitOpenedDocument = useCallback(
    async (result: Awaited<ReturnType<typeof openTypographFiles>>) => {
      reportTypePackDiagnostics(result.diagnosticsMessage)
      const restored = GraphDocumentMapper.toDomain(result.doc)
      const success = await replaceDocument(restored)
      if (!success) {
        console.error('Failed to import diagram')
        return
      }
      onImportSuccess?.()
    },
    [replaceDocument, onImportSuccess]
  )

  const handleImportJSON = useCallback(
    async (input: File | File[] | FileList): Promise<void> => {
      try {
        const result = await openTypographFiles(toFileArray(input))
        await commitOpenedDocument(result)
      } catch (err) {
        console.error('Import failed:', err)
        window.alert(err instanceof Error ? err.message : String(err))
      }
    },
    [commitOpenedDocument]
  )

  const handlePluginImport = useCallback(
    (format: string, input: File | File[] | FileList) => {
      const files = toFileArray(input)

      if (format === 'json') {
        void handleImportJSON(files)
        return
      }

      const plugin = pluginRegistry.getImportPlugin(format)
      if (!plugin) return
      const file = files[0]
      if (!file) return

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
            onImportSuccess?.()
          }
        } catch (err) {
          console.error(`Import failed for ${format}:`, err)
        }
      }
      reader.readAsText(file)
    },
    [handleImportJSON, replaceDocument, onImportSuccess]
  )

  const handleOpenTypographDocument = useCallback(async () => {
    try {
      const files = await pickTypographOpenFiles('document')
      if (!files) return
      await handleImportJSON(files)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      console.error('Open document failed:', err)
      window.alert(err instanceof Error ? err.message : String(err))
    }
  }, [handleImportJSON])

  const handleOpenTypographFolder = useCallback(async () => {
    if (!supportsDirectoryPicker()) {
      window.alert(
        'Open Typograph Folder requires a browser with the File System Access API. Use Open Typograph Document… and multi-select the document plus type packs instead.'
      )
      return
    }

    try {
      const handle = await window.showDirectoryPicker!()
      const root = directoryHandleToFolderEntry(handle)
      const scanned = await scanTypographFolderTree(root)

      if (scanned.documents.length === 0) {
        window.alert('No .typograph.json documents found in that folder.')
        return
      }

      let documentEntry = scanned.documents[0]
      if (!documentEntry) {
        window.alert('No .typograph.json documents found in that folder.')
        return
      }
      if (scanned.documents.length > 1) {
        const paths = scanned.documents.map((entry) => entry.relativePath)
        const chosen = onChooseDiagram
          ? await onChooseDiagram(paths)
          : window.prompt(
              `Multiple documents found. Enter one path:\n${paths.join('\n')}`,
              paths[0]
            )
        if (!chosen) return
        const match = scanned.documents.find((entry) => entry.relativePath === chosen)
        if (!match) {
          window.alert(`Unknown document path: ${chosen}`)
          return
        }
        documentEntry = match
      }

      const documentFile = await documentEntry.getFile()
      const documentText = await documentFile.text()
      const documentJson = JSON.parse(documentText) as unknown
      const packPayloads = await Promise.all(
        scanned.packs.map((entry) => scannedFileToPackPayload(entry))
      )

      const result = await openTypographDocumentWithPackPayloads(documentJson, packPayloads)
      if (scanned.truncated) {
        const extra = 'Folder scan hit depth or file limits; some packs may be missing.'
        result.diagnosticsMessage = result.diagnosticsMessage
          ? `${result.diagnosticsMessage}\n${extra}`
          : extra
      }
      await commitOpenedDocument(result)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      console.error('Folder open failed:', err)
      window.alert(err instanceof Error ? err.message : String(err))
    }
  }, [commitOpenedDocument, onChooseDiagram])

  return {
    handleImportJSON,
    handlePluginImport,
    handleOpenTypographDocument,
    handleOpenTypographFolder,
    supportsFolderOpen: supportsDirectoryPicker(),
  }
}
