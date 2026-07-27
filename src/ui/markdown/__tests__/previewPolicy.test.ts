import { describe, expect, it } from 'vitest'

import {
  assessMarkdownPreview,
  MAX_MARKDOWN_PREVIEW_CHARACTERS,
  MAX_MARKDOWN_PREVIEW_LINES,
} from '../previewPolicy'

describe('assessMarkdownPreview', () => {
  it('supports content at both preview limits', () => {
    const lineCount = MAX_MARKDOWN_PREVIEW_LINES
    const lineBreaks = '\n'.repeat(lineCount - 1)
    const markdown = lineBreaks.padEnd(MAX_MARKDOWN_PREVIEW_CHARACTERS, 'x')

    expect(assessMarkdownPreview(markdown)).toEqual({
      supported: true,
      characterCount: MAX_MARKDOWN_PREVIEW_CHARACTERS,
      lineCount,
    })
  })

  it('rejects content over the character limit', () => {
    const assessment = assessMarkdownPreview('x'.repeat(MAX_MARKDOWN_PREVIEW_CHARACTERS + 1))

    expect(assessment).toMatchObject({
      supported: false,
      characterCount: MAX_MARKDOWN_PREVIEW_CHARACTERS + 1,
      lineCount: 1,
      maxCharacters: MAX_MARKDOWN_PREVIEW_CHARACTERS,
      maxLines: MAX_MARKDOWN_PREVIEW_LINES,
    })
  })

  it('rejects content over the line limit', () => {
    const assessment = assessMarkdownPreview('\n'.repeat(MAX_MARKDOWN_PREVIEW_LINES))

    expect(assessment).toMatchObject({
      supported: false,
      characterCount: MAX_MARKDOWN_PREVIEW_LINES,
      lineCount: MAX_MARKDOWN_PREVIEW_LINES + 1,
    })
  })
})
