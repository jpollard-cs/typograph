import type { MermaidBlock } from './shared'

/** Opening fence: marker + optional info string (language). */
const OPEN_FENCE_LINE = /^(\s*)(```|~~~)([^`\n]*)$/
/** Closing fence: marker only (info string must be empty per CommonMark). */
const CLOSE_FENCE_LINE = /^(\s*)(```|~~~)[ \t]*$/

export interface MarkdownFence {
  readonly marker: '```' | '~~~'
  readonly language: string
  readonly openOffset: number
  readonly openLine: number
  readonly contentStartOffset: number
  readonly contentStartLine: number
  readonly closeOffset: number
  readonly closeEndOffset: number
  readonly content: string
}

/**
 * Collect top-level fenced code blocks only. Lines that look like fences inside an
 * already-open block are treated as content (e.g. a documented ```mermaid example
 * inside a ```markdown fence) until a proper closing fence with an empty info string.
 */
export function findTopLevelFences(text: string): readonly MarkdownFence[] {
  const lines = text.split('\n')
  const fences: MarkdownFence[] = []
  let offset = 0
  let open: {
    marker: '```' | '~~~'
    language: string
    openOffset: number
    openLine: number
    contentStartOffset: number
    contentStartLine: number
  } | null = null

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex]
    const lineStart = offset
    const nextOffset = offset + line.length + (lineIndex < lines.length - 1 ? 1 : 0)

    if (!open) {
      const openMatch = OPEN_FENCE_LINE.exec(line)
      if (openMatch) {
        const marker = openMatch[2] as '```' | '~~~'
        const language = openMatch[3].trim().split(/\s+/)[0]?.toLowerCase() ?? ''
        open = {
          marker,
          language,
          openOffset: lineStart,
          openLine: lineIndex + 1,
          contentStartOffset: nextOffset,
          contentStartLine: lineIndex + 2,
        }
      }
      offset = nextOffset
      continue
    }

    const closeMatch = CLOSE_FENCE_LINE.exec(line)
    if (closeMatch && closeMatch[2] === open.marker) {
      const content = text.slice(open.contentStartOffset, lineStart)
      const normalizedContent =
        content.endsWith('\n') && open.contentStartOffset < lineStart
          ? content.slice(0, -1)
          : content
      fences.push({
        marker: open.marker,
        language: open.language,
        openOffset: open.openOffset,
        openLine: open.openLine,
        contentStartOffset: open.contentStartOffset,
        contentStartLine: open.contentStartLine,
        closeOffset: lineStart,
        closeEndOffset: nextOffset,
        content: normalizedContent,
      })
      open = null
    }

    offset = nextOffset
  }

  return fences
}

function isMermaidLanguage(language: string): boolean {
  return language === 'mermaid' || language.startsWith('mermaid')
}

export function findTopLevelMermaidBlocks(text: string): readonly MermaidBlock[] {
  return findTopLevelFences(text)
    .filter((fence) => isMermaidLanguage(fence.language))
    .map((fence) => ({
      key: `inline-${fence.contentStartOffset}`,
      code: fence.content,
      contentStartLine: fence.contentStartLine,
    }))
}

export function hasTopLevelMermaidFence(text: string): boolean {
  return findTopLevelMermaidBlocks(text).length > 0
}

export function findActiveTopLevelMermaidBlock(text: string, cursor: number): MermaidBlock | null {
  const fences = findTopLevelFences(text).filter((fence) => isMermaidLanguage(fence.language))
  if (fences.length === 0) return null

  let fallback: MermaidBlock | null = null
  for (const fence of fences) {
    const block: MermaidBlock = {
      key: `inline-${fence.contentStartOffset}`,
      code: fence.content,
      contentStartLine: fence.contentStartLine,
    }
    if (!fallback) fallback = block
    if (cursor >= fence.openOffset && cursor <= fence.closeEndOffset) return block
  }
  return fallback
}
