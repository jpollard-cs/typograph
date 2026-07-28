/**
 * Classify a multi-file open selection into one Typograph document + type packs.
 */

export type ClassifiedTypographOpenFiles =
  { ok: true; documentFile: File; packFiles: File[] } | { ok: false; error: string }

export function isTypePackFileName(name: string): boolean {
  return name.toLowerCase().endsWith('.typograph-types.json')
}

export function isTypographDocumentFileName(name: string): boolean {
  const lower = name.toLowerCase()
  if (isTypePackFileName(lower)) return false
  return lower.endsWith('.typograph.json') || lower.endsWith('.json')
}

export function classifyTypographOpenFiles(files: readonly File[]): ClassifiedTypographOpenFiles {
  if (files.length === 0) {
    return { ok: false, error: 'Select a Typograph document to open.' }
  }

  const packFiles = files.filter((file) => isTypePackFileName(file.name))
  const documentFiles = files.filter((file) => isTypographDocumentFileName(file.name))
  const otherFiles = files.filter(
    (file) => !isTypePackFileName(file.name) && !isTypographDocumentFileName(file.name)
  )

  if (otherFiles.length > 0) {
    return {
      ok: false,
      error: `Unsupported file type: ${otherFiles.map((file) => file.name).join(', ')}`,
    }
  }

  if (documentFiles.length === 0) {
    return {
      ok: false,
      error: 'Select a Typograph document (.typograph.json). Type packs alone cannot be opened.',
    }
  }

  if (documentFiles.length > 1) {
    return {
      ok: false,
      error: `Select exactly one Typograph document (found ${documentFiles.length}).`,
    }
  }

  const documentFile = documentFiles[0]
  if (!documentFile) {
    return { ok: false, error: 'Select a Typograph document (.typograph.json).' }
  }

  return {
    ok: true,
    documentFile,
    packFiles,
  }
}
