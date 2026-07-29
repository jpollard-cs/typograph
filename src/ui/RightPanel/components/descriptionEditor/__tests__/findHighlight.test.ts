import { describe, expect, it } from 'vitest'

import {
  decorateHighlightedHtmlWithFindMarks,
  mapSourceMatchesToPreviewText,
  renderSourceWithFindMarks,
} from '../findHighlight'
import { findMatches } from '../findReplace'

describe('find highlight helpers', () => {
  it('wraps matches in escaped source output', () => {
    const source = 'alpha beta alpha'
    const matches = findMatches(source, 'alpha')
    const html = renderSourceWithFindMarks(source, matches, 1)
    expect(html).toContain('description-find-mark-current')
    expect(html).toMatch(
      /<mark class="description-find-mark">alpha<\/mark> beta <mark class="description-find-mark description-find-mark-current">alpha<\/mark>/
    )
  })

  it('injects marks into pre-highlighted HTML without breaking tags', () => {
    const source = 'ab'
    const highlighted = '<span class="token">a</span><span class="token">b</span>'
    const html = decorateHighlightedHtmlWithFindMarks(
      highlighted,
      source,
      [{ start: 0, end: 2 }],
      0
    )
    expect(html).toContain('<mark class="description-find-mark description-find-mark-current">')
    expect(html).toContain('</mark>')
    expect(html).toContain('<span class="token">a</span>')
  })

  it('maps source matches onto flattened preview text in order', () => {
    const source = 'one two one'
    const matches = findMatches(source, 'one')
    expect(mapSourceMatchesToPreviewText(source, 'one two one', matches)).toEqual([
      { start: 0, end: 3 },
      { start: 8, end: 11 },
    ])
  })
})
