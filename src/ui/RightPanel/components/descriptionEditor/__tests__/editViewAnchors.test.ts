import { describe, expect, it } from 'vitest'

import {
  capturePreviewViewAnchor,
  resolveEditorScrollTopAfterEdit,
  resolvePreviewScrollTopForAnchor,
} from '../editViewAnchors'

import type { EditorSpanGeometry } from '../editViewAnchors'

/**
 * jsdom performs no layout, so every rect would otherwise be zero. Blocks are described as
 * `[sourceLine, contentTop, height]` in the preview's own scrollable content space, and the stub
 * converts them to viewport rects the way a real browser would for the given scroll offset.
 */
function buildPreview(
  blocks: ReadonlyArray<readonly [number, number, number]>,
  options: { scrollTop?: number; clientHeight?: number } = {}
): HTMLElement {
  const { scrollTop = 0, clientHeight = 400 } = options
  const previewTop = 100
  const contentHeight = blocks.reduce((total, [, top, height]) => Math.max(total, top + height), 0)

  const preview = document.createElement('div')
  preview.scrollTop = scrollTop
  Object.defineProperty(preview, 'clientHeight', { value: clientHeight, configurable: true })
  Object.defineProperty(preview, 'scrollHeight', { value: contentHeight, configurable: true })
  preview.getBoundingClientRect = () => new DOMRect(0, previewTop, 600, clientHeight)

  for (const [sourceLine, top, height] of blocks) {
    const element = document.createElement('p')
    element.dataset.sourceStart = String(sourceLine)
    element.dataset.sourceEnd = String(sourceLine)
    element.getBoundingClientRect = () =>
      new DOMRect(0, previewTop + top - preview.scrollTop, 600, height)
    preview.appendChild(element)
  }

  return preview
}

describe('resolveEditorScrollTopAfterEdit', () => {
  const span = (top: number, height: number): EditorSpanGeometry => ({ top, height })

  it('holds the scroll offset when the edited span is below the viewport top', () => {
    // The span starts under the fold, so nothing above the viewport changed height.
    expect(resolveEditorScrollTopAfterEdit(500, span(800, 40), span(800, 120))).toBe(500)
  })

  it('holds the scroll offset when the edited span straddles the viewport top', () => {
    // Keeping the offset pins the span's own first line, which is the block being acted on.
    expect(resolveEditorScrollTopAfterEdit(500, span(460, 100), span(460, 300))).toBe(500)
  })

  it('shifts by the height the edit added above the viewport', () => {
    expect(resolveEditorScrollTopAfterEdit(500, span(100, 40), span(100, 160))).toBe(620)
  })

  it('shifts back up when the edit removed height above the viewport', () => {
    expect(resolveEditorScrollTopAfterEdit(500, span(100, 160), span(100, 40))).toBe(380)
  })

  it('lands exactly at the top when the whole span above the viewport collapses', () => {
    // The span filled everything above the fold and was emptied, so the document scrolls to 0. No
    // valid geometry can push it below that, since a span above the fold cannot shrink by more
    // than its own height.
    expect(resolveEditorScrollTopAfterEdit(50, span(0, 50), span(0, 0))).toBe(0)
  })

  it('falls back to the captured offset when the span could not be measured', () => {
    expect(resolveEditorScrollTopAfterEdit(500, null, span(100, 40))).toBe(500)
    expect(resolveEditorScrollTopAfterEdit(500, span(100, 40), null)).toBe(500)
  })

  it('treats a span whose bottom exactly meets the viewport top as being above it', () => {
    expect(resolveEditorScrollTopAfterEdit(500, span(400, 100), span(400, 150))).toBe(550)
  })
})

describe('capturePreviewViewAnchor', () => {
  it('returns null when nothing is annotated', () => {
    expect(capturePreviewViewAnchor(buildPreview([]))).toBeNull()
  })

  it('anchors to the block covering the top of the viewport', () => {
    // A tall block spanning the fold must keep the anchor rather than handing it to the next one.
    const preview = buildPreview(
      [
        [1, 0, 200],
        [10, 200, 600],
        [40, 800, 200],
      ],
      { scrollTop: 300 }
    )

    expect(capturePreviewViewAnchor(preview)).toEqual({ sourceLine: 10, viewportOffset: -100 })
  })

  it('anchors to the first block below the fold when none covers it', () => {
    const preview = buildPreview(
      [
        [10, 300, 100],
        [20, 420, 100],
      ],
      { scrollTop: 300 }
    )

    expect(capturePreviewViewAnchor(preview)).toEqual({ sourceLine: 10, viewportOffset: 0 })
  })

  it('prefers the outermost element when a line is annotated more than once', () => {
    const preview = buildPreview([[7, 0, 100]], { scrollTop: 0 })
    const nested = document.createElement('span')
    nested.dataset.sourceStart = '7'
    nested.getBoundingClientRect = () => new DOMRect(0, 140, 600, 20)
    preview.firstElementChild?.appendChild(nested)

    expect(capturePreviewViewAnchor(preview)).toEqual({ sourceLine: 7, viewportOffset: 0 })
  })
})

describe('resolvePreviewScrollTopForAnchor', () => {
  it('puts the anchored block back at the same place on screen', () => {
    // The edit above it grew, so the block now starts at content offset 500 instead of 200. It was
    // 100px above the fold, and has to end up 100px above the fold again.
    const preview = buildPreview(
      [
        [1, 0, 500],
        [10, 500, 100],
        [20, 620, 780],
      ],
      { scrollTop: 300, clientHeight: 400 }
    )

    expect(
      resolvePreviewScrollTopForAnchor(preview, { sourceLine: 10, viewportOffset: -100 })
    ).toBe(600)
  })

  it('leaves the offset alone when the anchored block did not move', () => {
    const preview = buildPreview(
      [
        [1, 0, 300],
        [10, 300, 100],
        [20, 420, 880],
      ],
      { scrollTop: 300, clientHeight: 400 }
    )

    expect(resolvePreviewScrollTopForAnchor(preview, { sourceLine: 10, viewportOffset: 0 })).toBe(
      300
    )
  })

  it('falls back to the nearest preceding block when the exact line is gone', () => {
    // Line 10 no longer starts a block, so line 4 stands in and is placed where 10 used to sit.
    const preview = buildPreview(
      [
        [1, 0, 200],
        [4, 200, 400],
      ],
      { scrollTop: 0, clientHeight: 400 }
    )

    expect(resolvePreviewScrollTopForAnchor(preview, { sourceLine: 10, viewportOffset: 50 })).toBe(
      150
    )
  })

  it('returns null when no block at or above the anchor survives', () => {
    const preview = buildPreview([[30, 0, 100]], { scrollTop: 0 })
    expect(resolvePreviewScrollTopForAnchor(preview, { sourceLine: 10, viewportOffset: 0 })).toBe(
      null
    )
  })

  it('clamps to the scrollable range', () => {
    const preview = buildPreview(
      [
        [1, 0, 100],
        [10, 100, 100],
      ],
      { scrollTop: 0, clientHeight: 400 }
    )

    // Content is shorter than the viewport, so there is nowhere to scroll to.
    expect(
      resolvePreviewScrollTopForAnchor(preview, { sourceLine: 10, viewportOffset: -500 })
    ).toBe(0)
  })
})
