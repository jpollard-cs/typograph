import { loadGraphDocFromJson } from '../../core/document'
import { parseDocumentJsonBytes } from '../../core/document/parseDocumentJson'
import { MAX_DOCUMENT_FILE_BYTES, assertOpenTypePackBudget } from '../../core/json/jsonSafety'
import {
  classifyTypographOpenFiles,
  formatTypePackDiagnostics,
  hydrateGraphDocTypePacks,
  parseTypeSystemArtifactBytes,
  type TypePackFilePayload,
  type TypeResolutionResult,
} from '../../core/typeSystem'
import { appendRuntimeErrorLogEntry } from '../diagnostics/runtimeErrorLog'

import type { TGraphDoc } from '../../core/graphSchema'

async function fileToPackPayload(file: File): Promise<TypePackFilePayload> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const { value } = parseTypeSystemArtifactBytes(bytes, file.name)
  return {
    source: file.name,
    bytes,
    json: value,
  }
}

function assertDocumentFileSize(file: File): void {
  if (file.size > MAX_DOCUMENT_FILE_BYTES) {
    throw new Error(`Document '${file.name}' exceeds ${MAX_DOCUMENT_FILE_BYTES} bytes`)
  }
}

export interface OpenTypographFilesResult {
  doc: TGraphDoc
  resolution: TypeResolutionResult
  diagnosticsMessage: string
}

export async function openTypographFiles(
  files: readonly File[]
): Promise<OpenTypographFilesResult> {
  const classified = classifyTypographOpenFiles(files)
  if (!classified.ok) {
    throw new Error(classified.error)
  }

  assertDocumentFileSize(classified.documentFile)
  assertOpenTypePackBudget(
    classified.packFiles.map((file) => ({ size: file.size, name: file.name }))
  )

  const documentBuffer = await classified.documentFile.arrayBuffer()
  const { value: raw } = parseDocumentJsonBytes(
    new Uint8Array(documentBuffer),
    classified.documentFile.name
  )

  const baseDoc = loadGraphDocFromJson(raw)
  const packPayloads = await Promise.all(
    classified.packFiles.map((file) => fileToPackPayload(file))
  )
  const { doc, resolution } = await hydrateGraphDocTypePacks(baseDoc, packPayloads)

  return {
    doc,
    resolution,
    diagnosticsMessage: formatTypePackDiagnostics(resolution),
  }
}

export async function applyTypePackFilesToGraphDoc(
  doc: TGraphDoc,
  packFiles: readonly File[]
): Promise<OpenTypographFilesResult> {
  assertOpenTypePackBudget(packFiles.map((file) => ({ size: file.size, name: file.name })))
  const packPayloads = await Promise.all(packFiles.map((file) => fileToPackPayload(file)))
  const { doc: next, resolution } = await hydrateGraphDocTypePacks(doc, packPayloads, {
    synthesizeRequirementsFromPacks: true,
  })

  return {
    doc: next,
    resolution,
    diagnosticsMessage: formatTypePackDiagnostics(resolution),
  }
}

export async function openTypographDocumentWithPackPayloads(
  documentJson: unknown,
  packs: readonly TypePackFilePayload[]
): Promise<OpenTypographFilesResult> {
  const baseDoc = loadGraphDocFromJson(documentJson)
  const { doc, resolution } = await hydrateGraphDocTypePacks(baseDoc, packs)
  return {
    doc,
    resolution,
    diagnosticsMessage: formatTypePackDiagnostics(resolution),
  }
}

export function reportTypePackDiagnostics(message: string): void {
  if (!message) return
  // Durable trail for Event Log Viewer (in addition to the interactive alert).
  appendRuntimeErrorLogEntry({
    kind: 'error',
    message: `Type pack resolution:\n${message}`,
    source: 'type-pack',
  })
  window.alert(`Type pack resolution:\n${message}`)
}
