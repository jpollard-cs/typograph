/**
 * Open Typograph files via Chromium's showOpenFilePicker when available.
 *
 * Chromium only allows simple extensions (e.g. `.json`) in `types.accept` —
 * compound suffixes like `.typograph.json` throw. We therefore accept `.json`
 * in the API picker, then filter by Typograph name rules.
 *
 * Keep `excludeAcceptAllOption` false: on macOS the type dropdown is easy to
 * miss, and a strict-only filter can make the first open look like there are
 * no selectable `.typograph.json` files until the dialog is reopened.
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

/**
 * Hidden `<input type="file">` accept list. Prefer simple `.json` so macOS/Safari
 * show JSON files on the first open; compound names are enforced after pick.
 */
export const TYPOGRAPH_DOCUMENT_FILE_INPUT_ACCEPT = [
  '.json',
  '.typograph.json',
  '.typograph-types.json',
] as const

export const TYPOGRAPH_TYPE_PACK_FILE_INPUT_ACCEPT = ['.json', '.typograph-types.json'] as const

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
  // Multiple MIME keys improve matching when the OS classifies JSON oddly.
  const accept = {
    'application/json': [...OPEN_FILE_PICKER_JSON_EXTENSIONS],
    'text/json': [...OPEN_FILE_PICKER_JSON_EXTENSIONS],
  }

  if (kind === 'typePack') {
    return [
      {
        description: 'Typograph Type Pack (*.json)',
        accept,
      },
    ]
  }

  return [
    {
      description: 'Typograph Document (*.json)',
      accept,
    },
  ]
}

/** Best-effort `accept` attribute for `<input type="file">` fallback. */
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
  inputAccept: string
  multiple: boolean
  types: FilePickerAcceptType[]
} {
  if (kind === 'typePack') {
    return {
      inputAccept: buildFileInputAccept(TYPOGRAPH_TYPE_PACK_FILE_INPUT_ACCEPT),
      multiple: false,
      types: buildTypographFilePickerTypes('typePack'),
    }
  }
  return {
    inputAccept: buildFileInputAccept(TYPOGRAPH_DOCUMENT_FILE_INPUT_ACCEPT),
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
        // Allow "All files" so macOS users are not stuck on a filter that hides
        // `.typograph.json` on the first open (Options dropdown is easy to miss).
        excludeAcceptAllOption: false,
        types: config.types,
      })
      picked = await Promise.all(handles.map((handle) => handle.getFile()))
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null
      // Fall back to <input> if the File System Access types are rejected.
      console.warn('showOpenFilePicker failed; falling back to file input', err)
      picked = await pickFilesViaHiddenInput(config.inputAccept, config.multiple)
    }
  } else {
    picked = await pickFilesViaHiddenInput(config.inputAccept, config.multiple)
  }

  if (!picked || picked.length === 0) return null
  return rejectIfNoMatchingFiles(kind, picked)
}

export async function pickTypographTypePackFile(): Promise<File | null> {
  const files = await pickTypographOpenFiles('typePack')
  return files?.[0] ?? null
}
