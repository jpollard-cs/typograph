/**
 * Open Typograph files via Chromium's showOpenFilePicker when available.
 *
 * Compound extensions like `.typograph.json` are poorly filtered by
 * `<input accept="...">` on macOS; the File System Access API `types`
 * filter is more reliable. Falls back to a transient hidden input.
 */

export const TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS = [
  '.typograph.json',
  '.typograph-types.json',
] as const

export const TYPOGRAPH_TYPE_PACK_EXTENSIONS = ['.typograph-types.json'] as const

export type FilePickerAcceptType = {
  description: string
  accept: Record<string, string[]>
}

export type PickTypographFilesKind = 'document' | 'typePack'

export function buildTypographFilePickerTypes(
  kind: PickTypographFilesKind
): FilePickerAcceptType[] {
  if (kind === 'typePack') {
    return [
      {
        description: 'Typograph Type Pack',
        accept: { 'application/json': [...TYPOGRAPH_TYPE_PACK_EXTENSIONS] },
      },
    ]
  }

  return [
    {
      description: 'Typograph',
      accept: { 'application/json': [...TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS] },
    },
  ]
}

/** Best-effort `accept` attribute for `<input type="file">` fallback. */
export function buildFileInputAccept(extensions: readonly string[]): string {
  return extensions.join(',')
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

/**
 * Pick Typograph document(s) + optional type packs, or a single type pack.
 * Returns `null` when the user cancels.
 */
export async function pickTypographOpenFiles(
  kind: PickTypographFilesKind = 'document'
): Promise<File[] | null> {
  const config = pickKindConfig(kind)

  if (supportsOpenFilePicker()) {
    try {
      const handles = await window.showOpenFilePicker!({
        multiple: config.multiple,
        excludeAcceptAllOption: true,
        types: config.types,
      })
      const files = await Promise.all(handles.map((handle) => handle.getFile()))
      return files.length > 0 ? files : null
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null
      throw err
    }
  }

  return pickFilesViaHiddenInput(buildFileInputAccept(config.extensions), config.multiple)
}

export async function pickTypographTypePackFile(): Promise<File | null> {
  const files = await pickTypographOpenFiles('typePack')
  return files?.[0] ?? null
}
