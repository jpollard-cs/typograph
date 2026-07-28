import { loadGraphDocFromJson } from '../../core/document'
import {
  classifyTypographOpenFiles,
  formatTypePackDiagnostics,
  hydrateGraphDocTypePacks,
  type TypePackFilePayload,
  type TypeResolutionResult,
} from '../../core/typeSystem'

import type { TGraphDoc } from '../../core/graphSchema'

async function fileToPackPayload(file: File): Promise<TypePackFilePayload> {
  const buffer = await file.arrayBuffer()
  return {
    source: file.name,
    bytes: new Uint8Array(buffer),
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

  const documentText = await classified.documentFile.text()
  let raw: unknown
  try {
    raw = JSON.parse(documentText) as unknown
  } catch (error) {
    throw new Error(
      `Failed to parse document '${classified.documentFile.name}': ${
        error instanceof Error ? error.message : String(error)
      }`
    )
  }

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
  window.alert(`Type pack resolution:\n${message}`)
}
