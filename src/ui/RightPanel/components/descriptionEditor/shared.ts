export const DEFAULT_DESCRIPTION_HEIGHT = 300
export const MIN_DESCRIPTION_HEIGHT = 300
export const DESCRIPTION_PANEL_MAX_HEIGHT = 1800
export const RESIZE_HEIGHT_STEP = 24
export const SYNC_MODE_HYSTERESIS_MS = 180
export const PREVIEW_FOCUS_TOP_GUTTER = 12
export const PREVIEW_FOCUS_BOTTOM_GUTTER = 16
export const PREVIEW_FOCUS_VIEWPORT_FIT_RATIO = 0.95

export type PreviewSyncMode = 'scroll' | 'cursor'

const MERMAID_DIAGRAM_START_REGEX =
  /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|quadrantChart|requirementDiagram|c4Context)\b/i

export type MermaidBlock = {
  key: string
  code: string
  contentStartLine: number
}

interface MarkdownAstNode {
  position?: {
    start?: { line?: number }
    end?: { line?: number }
  }
  data?: {
    hProperties?: Record<string, unknown>
  }
  children?: MarkdownAstNode[]
}

export function getDescriptionPanelMaxHeight(): number {
  if (typeof window === 'undefined') {
    return DESCRIPTION_PANEL_MAX_HEIGHT
  }
  const viewportCap = Math.floor(window.innerHeight * 0.95)
  return Math.max(MIN_DESCRIPTION_HEIGHT, Math.min(DESCRIPTION_PANEL_MAX_HEIGHT, viewportCap))
}

export function clampDescriptionPanelHeight(height: number): number {
  const maxHeight = getDescriptionPanelMaxHeight()
  return Math.min(maxHeight, Math.max(MIN_DESCRIPTION_HEIGHT, Math.round(height)))
}

export function getCursorLineNumber(text: string, cursor: number): number {
  return text.slice(0, Math.max(0, cursor)).split('\n').length
}

export function parseSourceLineValue(value: string | undefined): number | null {
  if (!value) return null
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : null
}

export function getLineOffsetRange(
  text: string,
  lineNumber: number
): { start: number; end: number } {
  const lines = text.split('\n')
  const clampedLine = Math.max(1, Math.min(lines.length, lineNumber))
  let start = 0
  for (let i = 0; i < clampedLine - 1; i += 1) {
    start += lines[i].length + 1
  }
  const end = start + lines[clampedLine - 1].length
  return { start, end }
}

export function isRawMermaidMarkdown(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (trimmed.includes('```') || trimmed.includes('~~~')) return false

  const lines = trimmed.split('\n')
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('%%')) continue
    return MERMAID_DIAGRAM_START_REGEX.test(line)
  }

  return false
}

export function resolveAbsoluteLineFromFencedBlock(
  documentText: string,
  sourceStartLine: number,
  relativeLine: number
): number {
  const lines = documentText.split('\n')
  const safeStartLine = Math.max(1, Math.min(lines.length, sourceStartLine))
  const startsWithFence = lines[safeStartLine - 1]?.trimStart().startsWith('```') ?? false
  const base = startsWithFence ? safeStartLine + 1 : safeStartLine
  const absoluteLine = base + Math.max(0, relativeLine - 1)
  return Math.max(1, Math.min(lines.length, absoluteLine))
}

/**
 * Replace the source lines that produced a rendered markdown code block with new code content.
 * If the range includes fenced markdown delimiters (```/~~~), those are preserved and only the
 * inner code content is replaced.
 */
export function replaceCodeBlockBySourceLines(
  documentText: string,
  sourceStartLine: number,
  sourceEndLine: number,
  formattedCode: string
): string {
  const normalizedDocument = documentText.replace(/\r\n/g, '\n')
  const lines = normalizedDocument.split('\n')
  if (lines.length === 0) return documentText

  const startIndex = Math.max(0, Math.min(lines.length - 1, sourceStartLine - 1))
  const endIndex = Math.max(startIndex, Math.min(lines.length - 1, sourceEndLine - 1))
  const blockLines = lines.slice(startIndex, endIndex + 1)
  const codeLines = formattedCode.replace(/\r\n/g, '\n').replace(/\n$/, '')
  const replacementContent = codeLines.length > 0 ? codeLines.split('\n') : []

  const firstFenceIndex = blockLines.findIndex((line) => /^\s*(```|~~~)/.test(line))
  const reverseFenceIndex = [...blockLines]
    .reverse()
    .findIndex((line) => /^\s*(```|~~~)/.test(line))
  const lastFenceIndex = reverseFenceIndex === -1 ? -1 : blockLines.length - 1 - reverseFenceIndex

  const replacementBlock =
    firstFenceIndex >= 0 && lastFenceIndex > firstFenceIndex
      ? [
          ...blockLines.slice(0, firstFenceIndex + 1),
          ...replacementContent,
          ...blockLines.slice(lastFenceIndex),
        ]
      : replacementContent

  return [...lines.slice(0, startIndex), ...replacementBlock, ...lines.slice(endIndex + 1)].join(
    '\n'
  )
}

export const annotateMarkdownSourceLines = () => {
  const annotate = (node: MarkdownAstNode) => {
    const startLine = node.position?.start?.line
    const endLine = node.position?.end?.line
    if (typeof startLine === 'number' && typeof endLine === 'number') {
      if (!node.data) node.data = {}
      if (!node.data.hProperties) node.data.hProperties = {}
      node.data.hProperties['data-source-start'] = String(startLine)
      node.data.hProperties['data-source-end'] = String(endLine)
    }

    if (!Array.isArray(node.children)) return
    for (const child of node.children) {
      annotate(child)
    }
  }

  return (tree: MarkdownAstNode) => {
    annotate(tree)
  }
}
