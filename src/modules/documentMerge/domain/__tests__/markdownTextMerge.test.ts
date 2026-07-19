import {
  MAX_MARKDOWN_MERGE_CHARACTERS,
  MAX_MARKDOWN_MERGE_LINE_PAIRS,
  mergeMarkdownText,
} from '../markdownTextMerge'

describe('mergeMarkdownText', () => {
  it('combines edits to separate Markdown paragraphs', () => {
    const base = '# Service\n\nFirst paragraph.\n\nSecond paragraph.\n'
    const ours = '# Service\n\nUpdated first paragraph.\n\nSecond paragraph.\n'
    const theirs = '# Service\n\nFirst paragraph.\n\nUpdated second paragraph.\n'

    expect(mergeMarkdownText({ base, ours, theirs })).toEqual({
      markdown: '# Service\n\nUpdated first paragraph.\n\nUpdated second paragraph.\n',
      status: 'merged',
    })
  })

  it('combines independent prose and fenced-visualization edits', () => {
    const base = `# Delivery\n\nDraft notes.\n\n\`\`\`mermaid\nflowchart LR\n  A --> B\n\`\`\`\n\n\`\`\`typograph-chart\n{"version":"1.0","type":"bar"}\n\`\`\`\n`
    const ours = base.replace('Draft notes.', 'Reviewed notes.')
    const theirs = base.replace('"bar"', '"line"')

    const result = mergeMarkdownText({ base, ours, theirs })
    expect(result).toMatchObject({ status: 'merged' })
    if (result.status !== 'merged') return
    expect(result.markdown).toContain('Reviewed notes.')
    expect(result.markdown).toContain('"type":"line"')
    expect(result.markdown.endsWith('\n')).toBe(true)
  })

  it('returns overlapping edits as typed line hunks and keeps ours in the candidate', () => {
    const base = '# API\n\nStatus: draft\n'
    const ours = '# API\n\nStatus: approved\n'
    const theirs = '# API\n\nStatus: rejected\n'

    expect(mergeMarkdownText({ base, ours, theirs })).toEqual({
      conflicts: [
        {
          base: { lineCount: 1, startLine: 3, text: 'Status: draft\n' },
          ours: { lineCount: 1, startLine: 3, text: 'Status: approved\n' },
          theirs: { lineCount: 1, startLine: 3, text: 'Status: rejected\n' },
        },
      ],
      markdown: ours,
      status: 'needs-review',
    })
  })

  it('accepts the same concurrent insertion once', () => {
    const base = '# API\n'
    const changed = '# API\n\nShared note.\n'

    expect(mergeMarkdownText({ base, ours: changed, theirs: changed })).toEqual({
      markdown: changed,
      status: 'merged',
    })
  })

  it('preserves CRLF line endings from compatible edits', () => {
    const base = '# API\r\n\r\nOne.\r\n\r\nTwo.\r\n'
    const ours = base.replace('One.', 'First.')
    const theirs = base.replace('Two.', 'Second.')

    expect(mergeMarkdownText({ base, ours, theirs })).toEqual({
      markdown: '# API\r\n\r\nFirst.\r\n\r\nSecond.\r\n',
      status: 'merged',
    })
  })

  it('declines expensive character and line comparisons', () => {
    const oversized = 'x'.repeat(MAX_MARKDOWN_MERGE_CHARACTERS + 1)
    expect(mergeMarkdownText({ base: oversized, ours: oversized, theirs: oversized })).toEqual({
      status: 'limit-exceeded',
    })

    const lines = Array.from(
      { length: Math.floor(Math.sqrt(MAX_MARKDOWN_MERGE_LINE_PAIRS / 2)) + 2 },
      (_, index) => `${index}\n`
    ).join('')
    expect(mergeMarkdownText({ base: lines, ours: lines, theirs: lines })).toEqual({
      status: 'limit-exceeded',
    })
  })
})
