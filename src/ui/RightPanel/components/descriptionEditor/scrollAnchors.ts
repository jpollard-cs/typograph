import { parseSourceLineValue } from './shared'

export interface MarkdownScrollAnchor {
  readonly editorTop: number
  readonly previewTop: number
}

function lineStartOffsets(markdown: string): readonly number[] {
  const offsets = [0]
  for (let index = 0; index < markdown.length; index += 1) {
    if (markdown.charCodeAt(index) === 10) offsets.push(index + 1)
  }
  return offsets
}

function elementDepthFromRoot(element: HTMLElement, root: HTMLElement): number {
  let depth = 0
  let current: HTMLElement | null = element
  while (current && current !== root) {
    depth += 1
    current = current.parentElement
  }
  return depth
}

function sourceAnchorElements(previewRoot: HTMLElement): ReadonlyMap<number, HTMLElement> {
  const shallowestByLine = new Map<number, { element: HTMLElement; depth: number }>()
  const elements = previewRoot.querySelectorAll<HTMLElement>('[data-source-start]')

  for (const element of elements) {
    const sourceLine = parseSourceLineValue(element.dataset.sourceStart)
    if (sourceLine === null) continue

    const depth = elementDepthFromRoot(element, previewRoot)
    const existing = shallowestByLine.get(sourceLine)
    if (!existing || depth < existing.depth) {
      shallowestByLine.set(sourceLine, { element, depth })
    }
  }

  return new Map(
    Array.from(shallowestByLine, ([sourceLine, anchor]) => [sourceLine, anchor.element])
  )
}

function measureEditorLineTops(
  editor: HTMLElement,
  highlightLayer: HTMLElement,
  markdown: string,
  sourceLines: readonly number[]
): ReadonlyMap<number, number> {
  const offsets = lineStartOffsets(markdown)
  const targets = sourceLines
    .map((sourceLine) => ({ sourceLine, offset: offsets[sourceLine - 1] }))
    .filter(
      (target): target is { sourceLine: number; offset: number } =>
        typeof target.offset === 'number'
    )
    .sort((left, right) => left.offset - right.offset)

  const editorRect = editor.getBoundingClientRect()
  const measured = new Map<number, number>()
  const walker = document.createTreeWalker(highlightLayer, NodeFilter.SHOW_TEXT)
  let consumed = 0
  let targetIndex = 0
  let current = walker.nextNode()

  while (current && targetIndex < targets.length) {
    const textNode = current as Text
    const end = consumed + textNode.data.length

    while (targetIndex < targets.length) {
      const target = targets[targetIndex]
      if (target.offset >= end) break
      if (target.offset >= consumed) {
        const localOffset = target.offset - consumed
        const range = document.createRange()
        range.setStart(textNode, localOffset)
        range.setEnd(textNode, Math.min(textNode.data.length, localOffset + 1))
        const rect = range.getBoundingClientRect()
        if (rect.width > 0 || rect.height > 0) {
          measured.set(target.sourceLine, rect.top - editorRect.top + editor.scrollTop)
        }
      }
      targetIndex += 1
    }

    consumed = end
    current = walker.nextNode()
  }

  return measured
}

/**
 * Content-space top of each requested 1-based source line, measured from the rendered highlight
 * layer so that soft-wrapped lines are accounted for. Lines that could not be measured are absent.
 */
export function measureEditorSourceLineTops(
  editor: HTMLElement,
  highlightLayer: HTMLElement,
  markdown: string,
  sourceLines: readonly number[]
): ReadonlyMap<number, number> {
  return measureEditorLineTops(editor, highlightLayer, markdown, sourceLines)
}

function appendAnchor(
  anchors: MarkdownScrollAnchor[],
  editorTop: number,
  previewTop: number
): void {
  const previous = anchors.at(-1)
  if (previous && (editorTop <= previous.editorTop || previewTop <= previous.previewTop)) return
  anchors.push({ editorTop, previewTop })
}

export function measureMarkdownScrollAnchors(
  editor: HTMLElement,
  highlightLayer: HTMLElement,
  preview: HTMLElement,
  markdown: string
): readonly MarkdownScrollAnchor[] {
  const previewRoot = preview.querySelector<HTMLElement>('.description-markdown-preview')
  if (!previewRoot) return []

  const editorScrollable = Math.max(0, editor.scrollHeight - editor.clientHeight)
  const previewScrollable = Math.max(0, preview.scrollHeight - preview.clientHeight)
  if (editorScrollable <= 0 || previewScrollable <= 0) return []

  const elementsByLine = sourceAnchorElements(previewRoot)
  const sourceLines = Array.from(elementsByLine.keys()).sort((left, right) => left - right)
  const editorTops = measureEditorLineTops(editor, highlightLayer, markdown, sourceLines)
  const previewRect = preview.getBoundingClientRect()
  const anchors: MarkdownScrollAnchor[] = [{ editorTop: 0, previewTop: 0 }]

  for (const sourceLine of sourceLines) {
    const editorTop = editorTops.get(sourceLine)
    const element = elementsByLine.get(sourceLine)
    if (editorTop === undefined || !element) continue

    const previewTop = element.getBoundingClientRect().top - previewRect.top + preview.scrollTop
    if (editorTop <= 0 || previewTop <= 0) continue
    if (editorTop >= editorScrollable || previewTop >= previewScrollable) continue
    appendAnchor(anchors, editorTop, previewTop)
  }

  appendAnchor(anchors, editorScrollable, previewScrollable)
  return anchors.length >= 3 ? anchors : []
}

function interpolate(
  anchors: readonly MarkdownScrollAnchor[],
  position: number,
  source: 'editorTop' | 'previewTop',
  target: 'editorTop' | 'previewTop'
): number {
  if (anchors.length === 0) return 0
  const clamped = Math.max(0, position)
  let lowerIndex = 0
  let upperIndex = anchors.length - 1

  while (lowerIndex + 1 < upperIndex) {
    const middleIndex = Math.floor((lowerIndex + upperIndex) / 2)
    if (anchors[middleIndex][source] < clamped) {
      lowerIndex = middleIndex
    } else {
      upperIndex = middleIndex
    }
  }

  const lower = anchors[lowerIndex]
  const upper = anchors[upperIndex]
  if (clamped >= upper[source]) return upper[target]

  const sourceSpan = upper[source] - lower[source]
  if (sourceSpan <= 0) return lower[target]
  const ratio = (clamped - lower[source]) / sourceSpan
  return lower[target] + ratio * (upper[target] - lower[target])
}

export function mapEditorScrollTopToPreview(
  anchors: readonly MarkdownScrollAnchor[],
  editorScrollTop: number
): number {
  return interpolate(anchors, editorScrollTop, 'editorTop', 'previewTop')
}

export function mapPreviewScrollTopToEditor(
  anchors: readonly MarkdownScrollAnchor[],
  previewScrollTop: number
): number {
  return interpolate(anchors, previewScrollTop, 'previewTop', 'editorTop')
}
