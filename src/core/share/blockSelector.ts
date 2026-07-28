/** Built-in fence languages that share focus may deep-link into. */
export const SHARE_FOCUS_LANGUAGES = ['mermaid', 'typograph-chart'] as const

export type ShareFocusLanguage = (typeof SHARE_FOCUS_LANGUAGES)[number]

export type ParsedBlockSelector =
  | { readonly kind: 'lang-index'; readonly language: ShareFocusLanguage; readonly index: number }
  | { readonly kind: 'line'; readonly startLine: number }

export interface ResolvedBlockFocus {
  readonly language: ShareFocusLanguage
  readonly index: number
  readonly startLine: number
  readonly endLine: number
}

export function isShareFocusLanguage(value: string): value is ShareFocusLanguage {
  return (SHARE_FOCUS_LANGUAGES as readonly string[]).includes(value)
}

/**
 * Parse `block` query values:
 * - `mermaid:0` / `typograph-chart:1` — 0-based index of that language in the node markdown
 * - `L42` — 1-based source line fallback (opening fence line preferred)
 */
export function parseBlockSelector(raw: string | null | undefined): ParsedBlockSelector | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value) return null

  const langMatch = /^(mermaid|typograph-chart):(\d+)$/i.exec(value)
  if (langMatch) {
    const language = langMatch[1].toLowerCase() as ShareFocusLanguage
    const index = Number.parseInt(langMatch[2], 10)
    if (!Number.isInteger(index) || index < 0) return null
    return { kind: 'lang-index', language, index }
  }

  const lineMatch = /^L(\d+)$/i.exec(value)
  if (lineMatch) {
    const startLine = Number.parseInt(lineMatch[1], 10)
    if (!Number.isInteger(startLine) || startLine < 1) return null
    return { kind: 'line', startLine }
  }

  return null
}

interface FenceMatch {
  readonly language: ShareFocusLanguage
  readonly startLine: number
  readonly endLine: number
}

function listShareFocusFences(markdown: string): readonly FenceMatch[] {
  const normalized = markdown.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  const fences: FenceMatch[] = []
  let open: { language: ShareFocusLanguage; startLine: number; marker: string } | null = null

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1
    const line = lines[i]
    const openMatch = /^(```|~~~)\s*([^\s`]*)/.exec(line)
    if (!open) {
      if (!openMatch) continue
      const language = openMatch[2].toLowerCase()
      if (!isShareFocusLanguage(language)) continue
      open = { language, startLine: lineNumber, marker: openMatch[1] }
      continue
    }

    if (line.startsWith(open.marker)) {
      fences.push({
        language: open.language,
        startLine: open.startLine,
        endLine: lineNumber,
      })
      open = null
    }
  }

  return fences
}

/**
 * Resolve a block selector against node markdown. Only built-in mermaid /
 * typograph-chart fences are considered (no remote plugin languages).
 */
export function resolveBlockInMarkdown(
  markdown: string | null | undefined,
  selector: ParsedBlockSelector
): ResolvedBlockFocus | null {
  if (typeof markdown !== 'string' || markdown.length === 0) return null

  const fences = listShareFocusFences(markdown)
  if (fences.length === 0) return null

  if (selector.kind === 'lang-index') {
    const matches = fences.filter((fence) => fence.language === selector.language)
    const hit = matches[selector.index]
    if (!hit) return null
    return {
      language: hit.language,
      index: selector.index,
      startLine: hit.startLine,
      endLine: hit.endLine,
    }
  }

  // Prefer an exact opening-line match, else the fence that contains the line.
  const exact = fences.find((fence) => fence.startLine === selector.startLine)
  if (exact) {
    const index = fences
      .filter((fence) => fence.language === exact.language)
      .findIndex((fence) => fence.startLine === exact.startLine)
    return {
      language: exact.language,
      index: Math.max(0, index),
      startLine: exact.startLine,
      endLine: exact.endLine,
    }
  }

  const containing = fences.find(
    (fence) => fence.startLine <= selector.startLine && selector.startLine <= fence.endLine
  )
  if (!containing) return null

  const index = fences
    .filter((fence) => fence.language === containing.language)
    .findIndex((fence) => fence.startLine === containing.startLine)

  return {
    language: containing.language,
    index: Math.max(0, index),
    startLine: containing.startLine,
    endLine: containing.endLine,
  }
}

export function formatBlockSelector(focus: {
  language: ShareFocusLanguage
  index: number
}): string {
  return `${focus.language}:${focus.index}`
}

/**
 * Extract fence body text (exclusive of opening/closing fence lines) for a
 * resolved share-focus block.
 */
export function extractFenceSource(
  markdown: string,
  focus: Pick<ResolvedBlockFocus, 'startLine' | 'endLine'>
): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  if (focus.startLine < 1 || focus.endLine <= focus.startLine) return ''
  return lines.slice(focus.startLine, focus.endLine - 1).join('\n')
}

/**
 * Build a canonical `lang:n` selector for a fence opening at `startLine`
 * (1-based). Returns null when the line is not a shareable fence.
 */
export function blockSelectorForStartLine(
  markdown: string | null | undefined,
  startLine: number | null | undefined
): string | null {
  if (typeof markdown !== 'string' || markdown.length === 0) return null
  if (typeof startLine !== 'number' || !Number.isInteger(startLine) || startLine < 1) return null
  const resolved = resolveBlockInMarkdown(markdown, { kind: 'line', startLine })
  if (!resolved) return null
  return formatBlockSelector(resolved)
}
