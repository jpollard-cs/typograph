import { describe, expect, it } from 'vitest'

import {
  mapEditorScrollTopToPreview,
  mapPreviewScrollTopToEditor,
  type MarkdownScrollAnchor,
} from '../scrollAnchors'

const anchors: readonly MarkdownScrollAnchor[] = [
  { editorTop: 0, previewTop: 0 },
  { editorTop: 500, previewTop: 300 },
  { editorTop: 1000, previewTop: 1200 },
]

describe('Markdown scroll anchors', () => {
  it('maps editor positions between adjacent source anchors', () => {
    expect(mapEditorScrollTopToPreview(anchors, 250)).toBe(150)
    expect(mapEditorScrollTopToPreview(anchors, 750)).toBe(750)
  })

  it('maps preview positions back through the same source anchors', () => {
    expect(mapPreviewScrollTopToEditor(anchors, 150)).toBe(250)
    expect(mapPreviewScrollTopToEditor(anchors, 750)).toBe(750)
  })

  it('clamps positions outside the measured range', () => {
    expect(mapEditorScrollTopToPreview(anchors, -100)).toBe(0)
    expect(mapEditorScrollTopToPreview(anchors, 1500)).toBe(1200)
  })
})
