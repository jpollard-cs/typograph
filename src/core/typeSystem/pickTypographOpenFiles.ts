/**
 * Open Typograph files via Chromium's showOpenFilePicker when available.
 *
 * Chromium only allows simple extensions (e.g. `.json`) in `types.accept` —
 * compound suffixes like `.typograph.json` throw. We therefore accept `.json`
 * in the API picker, then filter by Typograph name rules. The `<input>`
 * fallback can still use compound extensions in its `accept` attribute.
 */

import {
  isLegacyGraphJsonFileName,
  isTypePackFileName,
  isTypographDocumentFileName,
} from './classifyOpenFiles'

export const TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS = [
  '.typograph.json',
  '.typograph-types.json',
] as const

export const TYPOGRAPH_TYPE_PACK_EXTENSIONS = ['.typograph-types.json'] as const

/** Only simple extensions are valid for showOpenFilePicker `types.accept`. */
export const OPEN_FILE_PICKER_JSON_EXTENSIONS = ['.json'] as const

export type FilePickerAcceptType = {
  description: string
  accept: Record<string, string[]>
}

export type PickTypographFilesKind = 'document' | 'typePack'

/**
 * Chromium File System Access API picker types.
 * Must use simple extensions only (never `.typograph.json` / `.typograph-types.json`).
 */
export function buildTypographFilePickerTypes(
  kind: PickTypographFilesKind
): FilePickerAcceptType[] {
  if (kind === 'typePack') {
    return [
      {
        description: 'Typograph Type Pack',
        accept: { 'application/json': [...OPEN_FILE_PICKER_JSON_EXTENSIONS] },
      },
    ]
  }

  return [
    {
      description: 'Typograph',
      accept: { 'application/json': [...OPEN_FILE_PICKER_JSON_EXTENSIONS] },
    },
  ]
}

/** Best-effort `accept` attribute for `<input type="file">` fallback (compound OK). */
export function buildFileInputAccept(extensions: readonly string[]): string {
  return extensions.join(',')
}

export function filterPickedTypographFiles(
  kind: PickTypographFilesKind,
  files: readonly File[]
): File[] {
  if (kind === 'typePack') {
    return files.filter((file) => isTypePackFileName(file.name))
  }
  return files.filter(
    (file) =>
      isTypographDocumentFileName(file.name) ||
      isTypePackFileName(file.name) ||
      isLegacyGraphJsonFileName(file.name)
  )
}

export function supportsOpenFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function'
}

function pickKindConfig(kind: PickTypographFilesKind): {
  extensions: readonly string[]
  multiple: boolean
  types: FilePickerAcceptType[]
} {
  if (kind === 'typePack') {
    return {
      extensions: TYPOGRAPH_TYPE_PACK_EXTENSIONS,
      multiple: false,
      types: buildTypographFilePickerTypes('typePack'),
    }
  }
  return {
    extensions: TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS,
    multiple: true,
    types: buildTypographFilePickerTypes('document'),
  }
}

function pickFilesViaHiddenInput(accept: string, multiple: boolean): Promise<File[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = multiple
    input.style.display = 'none'

    let settled = false
    const finish = (files: File[] | null) => {
      if (settled) return
      settled = true
      window.removeEventListener('focus', onWindowFocus)
      input.remove()
      resolve(files)
    }

    const onWindowFocus = () => {
      // Dialog dismissal does not always fire `change`; give the input a tick.
      window.setTimeout(() => {
        if (settled) return
        const files = input.files ? Array.from(input.files) : []
        finish(files.length > 0 ? files : null)
      }, 300)
    }

    input.addEventListener('change', () => {
      const files = input.files ? Array.from(input.files) : []
      finish(files.length > 0 ? files : null)
    })

    document.body.appendChild(input)
    window.addEventListener('focus', onWindowFocus)
    input.click()
  })
}

function rejectIfNoMatchingFiles(kind: PickTypographFilesKind, files: readonly File[]): File[] {
  const filtered = filterPickedTypographFiles(kind, files)
  if (filtered.length === 0) {
    throw new Error(
      kind === 'typePack'
        ? 'Select a Typograph type pack (.typograph-types.json).'
        : 'Select a Typograph document (.typograph.json).'
    )
  }
  return filtered
}

/**
 * Pick Typograph document(s) + optional type packs, or a single type pack.
 * Returns `null` when the user cancels.
 *
 * `showOpenFilePicker` only accepts simple `.json`; compound Typograph suffixes
 * are enforced afterward via {@link filterPickedTypographFiles}.
 */
export async function pickTypographOpenFiles(
  kind: PickTypographFilesKind = 'document'
): Promise<File[] | null> {
  const config = pickKindConfig(kind)

  let picked: File[] | null = null

  if (supportsOpenFilePicker()) {
    try {
      const handles = await window.showOpenFilePicker!({
        multiple: config.multiple,
        excludeAcceptAllOption: true,
        types: config.types,
      })
      picked = await Promise.all(handles.map((handle) => handle.getFile()))
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null
      throw err
    }
  } else {
    picked = await pickFilesViaHiddenInput(buildFileInputAccept(config.extensions), config.multiple)
  }

  if (!picked || picked.length === 0) return null
  return rejectIfNoMatchingFiles(kind, picked)
}

export async function pickTypographTypePackFile(): Promise<File | null> {
  const files = await pickTypographOpenFiles('typePack')
  return files?.[0] ?? null
}
