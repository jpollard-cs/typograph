/**
 * Keeping both panes looking at the same content across a programmatic document edit.
 *
 * Preserving a raw `scrollTop` is only correct when the edit is below what the pane is showing.
 * Rewriting a block further up changes the height of everything above the viewport, so the same
 * offset now frames different content, and the two panes drift apart because only one of them
 * moved. Each pane is therefore re-anchored to a source line rather than to a pixel offset.
 *
 * The panes need different treatment. The editor renders every line, so the height change of the
 * rewritten span can be measured directly and applied as a delta. The preview renders blocks whose
 * heights have no relation to their source length, so it is re-anchored to the annotated element
 * nearest the top of its viewport.
 */

import { measureEditorSourceLineTops } from './scrollAnchors'
import { parseSourceLineValue } from './shared'

export interface EditorSpanGeometry {
  /** Content-space top of the span's first line. */
  readonly top: number
  /** Content-space height of the span. */
  readonly height: number
}

/**
 * Geometry of the source lines `[startLine, endLine]` within the editor's scrollable content.
 *
 * Returns null when the span cannot be measured, which asks callers to fall back to preserving the
 * raw scroll offset rather than guessing.
 */
export function measureEditorSpanGeometry(
  editor: HTMLElement,
  highlightLayer: HTMLElement,
  markdown: string,
  startLine: number,
  endLine: number
): EditorSpanGeometry | null {
  const totalLines = markdown.length === 0 ? 1 : markdown.split('\n').length
  const followingLine = endLine + 1
  const tops = measureEditorSourceLineTops(editor, highlightLayer, markdown, [
    startLine,
    followingLine,
  ])

  const top = tops.get(startLine)
  if (top === undefined) return null

  // A span running to the end of the document has no following line to measure against, so the
  // bottom of the scrollable content stands in for it.
  const bottom =
    followingLine > totalLines ? Math.max(top, editor.scrollHeight) : tops.get(followingLine)
  if (bottom === undefined) return null

  return { top, height: Math.max(0, bottom - top) }
}

/**
 * Editor scroll offset that keeps the same lines on screen after the span was rewritten.
 *
 * Only a span that sits entirely above the viewport moves the visible text, and it moves it by
 * exactly its own height change. A span that starts at or below the viewport top leaves everything
 * above it untouched, and a span straddling the viewport top stays pinned at its own first line,
 * which is the block the edit was about.
 */
export function resolveEditorScrollTopAfterEdit(
  scrollTop: number,
  before: EditorSpanGeometry | null,
  after: EditorSpanGeometry | null
): number {
  if (!before || !after) return scrollTop
  if (before.top + before.height > scrollTop) return scrollTop
  return Math.max(0, scrollTop + (after.height - before.height))
}

export interface PreviewViewAnchor {
  /** 1-based source line of the rendered block nearest the top of the preview viewport. */
  readonly sourceLine: number
  /** Distance from the top of the viewport to that block, negative when it starts above. */
  readonly viewportOffset: number
}

interface AnnotatedPreviewBlock {
  readonly sourceLine: number
  readonly viewportOffset: number
}

function annotatedPreviewBlocks(preview: HTMLElement): readonly AnnotatedPreviewBlock[] {
  const previewTop = preview.getBoundingClientRect().top
  const blocks: AnnotatedPreviewBlock[] = []
  const seen = new Set<number>()

  for (const element of preview.querySelectorAll<HTMLElement>('[data-source-start]')) {
    const sourceLine = parseSourceLineValue(element.dataset.sourceStart)
    if (sourceLine === null) continue
    // Elements are visited in document order, so the first hit for a line is its outermost block.
    if (seen.has(sourceLine)) continue
    seen.add(sourceLine)
    blocks.push({ sourceLine, viewportOffset: element.getBoundingClientRect().top - previewTop })
  }

  return blocks
}

/**
 * The rendered block the reader is looking at, as a source line plus where it sits on screen.
 *
 * The block covering the top of the viewport is preferred over the first one fully below it, so
 * that a tall block does not hand the anchor to whatever follows it.
 */
export function capturePreviewViewAnchor(preview: HTMLElement): PreviewViewAnchor | null {
  let covering: AnnotatedPreviewBlock | null = null
  let following: AnnotatedPreviewBlock | null = null

  for (const block of annotatedPreviewBlocks(preview)) {
    if (block.viewportOffset <= 0) {
      if (!covering || block.viewportOffset > covering.viewportOffset) covering = block
      continue
    }
    if (!following || block.viewportOffset < following.viewportOffset) following = block
  }

  return covering ?? following
}

/**
 * Preview scroll offset that puts `anchor` back where it was, or null when its block is gone.
 *
 * The nearest preceding block stands in when the anchored line itself no longer starts a block,
 * which happens when an edit reflows the source lines it was sitting on.
 */
export function resolvePreviewScrollTopForAnchor(
  preview: HTMLElement,
  anchor: PreviewViewAnchor
): number | null {
  let best: AnnotatedPreviewBlock | null = null

  for (const block of annotatedPreviewBlocks(preview)) {
    if (block.sourceLine > anchor.sourceLine) continue
    if (!best || block.sourceLine > best.sourceLine) best = block
  }

  if (!best) return null

  const scrollable = Math.max(0, preview.scrollHeight - preview.clientHeight)
  const target = preview.scrollTop + best.viewportOffset - anchor.viewportOffset
  return Math.max(0, Math.min(scrollable, target))
}
