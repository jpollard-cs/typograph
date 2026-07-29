import type { FindMatch } from './findReplace'

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const HTML_ENTITY = /^&(amp|lt|gt|quot|#39|#x27);/i

function entitySourceLength(entity: string): number {
  return 1
}

/**
 * Wrap find matches in already-highlighted (or escaped) editor HTML by walking tags/entities
 * in lockstep with the source string.
 */
export function decorateHighlightedHtmlWithFindMarks(
  highlightedHtml: string,
  source: string,
  matches: readonly FindMatch[],
  currentIndex: number
): string {
  if (matches.length === 0 || source.length === 0) return highlightedHtml

  const opens = new Map<number, string>()
  const closes = new Map<number, string>()
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]
    if (match.end <= match.start) continue
    const className =
      index === currentIndex
        ? 'description-find-mark description-find-mark-current'
        : 'description-find-mark'
    opens.set(match.start, `${opens.get(match.start) ?? ''}<mark class="${className}">`)
    closes.set(match.end, `</mark>${closes.get(match.end) ?? ''}`)
  }

  let output = ''
  let htmlIndex = 0
  let sourceOffset = 0

  const flushMarkers = (offset: number) => {
    if (closes.has(offset)) output += closes.get(offset)
    if (opens.has(offset)) output += opens.get(offset)
  }

  flushMarkers(0)

  while (htmlIndex < highlightedHtml.length && sourceOffset < source.length) {
    const char = highlightedHtml[htmlIndex]
    if (char === '<') {
      const end = highlightedHtml.indexOf('>', htmlIndex)
      if (end < 0) {
        output += highlightedHtml.slice(htmlIndex)
        break
      }
      output += highlightedHtml.slice(htmlIndex, end + 1)
      htmlIndex = end + 1
      continue
    }

    if (char === '&') {
      const entityMatch = highlightedHtml.slice(htmlIndex).match(HTML_ENTITY)
      if (entityMatch) {
        output += entityMatch[0]
        htmlIndex += entityMatch[0].length
        sourceOffset += entitySourceLength(entityMatch[0])
        flushMarkers(sourceOffset)
        continue
      }
    }

    output += char
    htmlIndex += 1
    sourceOffset += 1
    flushMarkers(sourceOffset)
  }

  if (htmlIndex < highlightedHtml.length) {
    output += highlightedHtml.slice(htmlIndex)
  }
  while (sourceOffset < source.length) {
    sourceOffset += 1
    flushMarkers(sourceOffset)
  }

  return output
}

/** Escape source text and wrap find matches — used when Prism highlighting is skipped. */
export function renderSourceWithFindMarks(
  source: string,
  matches: readonly FindMatch[],
  currentIndex: number
): string {
  if (matches.length === 0) return escapeHtml(source)

  const pieces: string[] = []
  let cursor = 0
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]
    if (match.start < cursor || match.end <= match.start) continue
    pieces.push(escapeHtml(source.slice(cursor, match.start)))
    const className =
      index === currentIndex
        ? 'description-find-mark description-find-mark-current'
        : 'description-find-mark'
    pieces.push(
      `<mark class="${className}">${escapeHtml(source.slice(match.start, match.end))}</mark>`
    )
    cursor = match.end
  }
  pieces.push(escapeHtml(source.slice(cursor)))
  return pieces.join('')
}

export interface PreviewTextRange {
  readonly start: number
  readonly end: number
}

/**
 * Map source matches onto flattened preview text by walking match strings in order.
 * Returns ranges in preview textContent space (may miss markdown-transformed spans).
 */
export function mapSourceMatchesToPreviewText(
  source: string,
  previewText: string,
  matches: readonly FindMatch[]
): readonly PreviewTextRange[] {
  const ranges: PreviewTextRange[] = []
  let searchFrom = 0
  for (const match of matches) {
    if (match.end <= match.start) continue
    const needle = source.slice(match.start, match.end)
    if (!needle) continue
    const foundAt = previewText.indexOf(needle, searchFrom)
    if (foundAt < 0) continue
    ranges.push({ start: foundAt, end: foundAt + needle.length })
    searchFrom = foundAt + needle.length
  }
  return ranges
}

export function collectPreviewTextNodes(root: HTMLElement): {
  readonly text: string
  readonly nodes: readonly { readonly node: Text; readonly start: number; readonly end: number }[]
} {
  const nodes: { node: Text; start: number; end: number }[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let text = ''
  let current = walker.nextNode()
  while (current) {
    const node = current as Text
    const start = text.length
    text += node.data
    nodes.push({ node, start, end: text.length })
    current = walker.nextNode()
  }
  return { text, nodes }
}

export function createDomRangesForPreviewText(
  nodes: readonly { readonly node: Text; readonly start: number; readonly end: number }[],
  ranges: readonly PreviewTextRange[]
): Range[] {
  const domRanges: Range[] = []
  for (const range of ranges) {
    let startNode: Text | null = null
    let startOffset = 0
    let endNode: Text | null = null
    let endOffset = 0
    for (const entry of nodes) {
      if (!startNode && range.start >= entry.start && range.start <= entry.end) {
        startNode = entry.node
        startOffset = range.start - entry.start
      }
      if (!endNode && range.end >= entry.start && range.end <= entry.end) {
        endNode = entry.node
        endOffset = range.end - entry.start
        break
      }
    }
    if (!startNode || !endNode) continue
    try {
      const domRange = document.createRange()
      domRange.setStart(startNode, startOffset)
      domRange.setEnd(endNode, endOffset)
      domRanges.push(domRange)
    } catch {
      // Ignore ranges the browser rejects (detached nodes, etc.).
    }
  }
  return domRanges
}
