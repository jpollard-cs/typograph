/**
 * Classify a multi-file open selection into one Typograph document + type packs.
 *
 * Documents must use the `.typograph.json` suffix so companion files like
 * `*.schema.json` are not treated as diagrams. A single plain `*.json` file is
 * still accepted as a legacy graph when no `.typograph.json` is present.
 */

export type ClassifiedTypographOpenFiles =
  { ok: true; documentFile: File; packFiles: File[] } | { ok: false; error: string }

export function isTypePackFileName(name: string): boolean {
  return name.toLowerCase().endsWith('.typograph-types.json')
}

export function isTypographDocumentFileName(name: string): boolean {
  const lower = name.toLowerCase()
  return lower.endsWith('.typograph.json') && !isTypePackFileName(lower)
}

/** Plain `.json` legacy graphs — excludes known non-document compound suffixes. */
export function isLegacyGraphJsonFileName(name: string): boolean {
  const lower = name.toLowerCase()
  if (!lower.endsWith('.json')) return false
  if (isTypographDocumentFileName(lower) || isTypePackFileName(lower)) return false
  if (lower.endsWith('.schema.json')) return false
  if (lower.endsWith('.typograph-profile.json')) return false
  if (lower.endsWith('.snapshot.json')) return false
  if (lower === 'typograph.config.json' || lower === 'typograph.lock.json') return false
  if (lower.endsWith('.merge.json')) return false
  return true
}

export function classifyTypographOpenFiles(files: readonly File[]): ClassifiedTypographOpenFiles {
  if (files.length === 0) {
    return { ok: false, error: 'Select a Typograph document to open.' }
  }

  const packFiles = files.filter((file) => isTypePackFileName(file.name))
  const documentFiles = files.filter((file) => isTypographDocumentFileName(file.name))
  const legacyFiles = files.filter((file) => isLegacyGraphJsonFileName(file.name))

  if (documentFiles.length > 1) {
    return {
      ok: false,
      error: `Select exactly one Typograph document (found ${documentFiles.length}).`,
    }
  }

  if (documentFiles.length === 1) {
    // Ignore siblings like *.schema.json when a real .typograph.json is present.
    return {
      ok: true,
      documentFile: documentFiles[0],
      packFiles,
    }
  }

  const legacyFile = legacyFiles[0]
  if (legacyFiles.length === 1 && legacyFile) {
    return {
      ok: true,
      documentFile: legacyFile,
      packFiles,
    }
  }

  if (legacyFiles.length > 1) {
    return {
      ok: false,
      error: `Select exactly one document (found ${legacyFiles.length} legacy .json files). Prefer .typograph.json.`,
    }
  }

  if (packFiles.length > 0) {
    return {
      ok: false,
      error: 'Select a Typograph document (.typograph.json). Type packs alone cannot be opened.',
    }
  }

  const names = files.map((file) => file.name).join(', ')
  return {
    ok: false,
    error: `No Typograph document found in selection (${names}). Choose a .typograph.json file.`,
  }
}
