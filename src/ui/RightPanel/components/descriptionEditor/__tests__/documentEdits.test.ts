import { describe, expect, it } from 'vitest'

import {
  mapCaretThroughEdit,
  mapSourceLineThroughEdit,
  measureDocumentEdit,
  measureDocumentEditLines,
} from '../documentEdits'

// Formatting the fenced block in the middle of this document is the motivating case: the block
// grows from one line to three, so everything below it shifts down by two lines.
const before = ['# Title', '', '```json', '{"a":1}', '```', '', 'Trailing paragraph.'].join('\n')
const after = [
  '# Title',
  '',
  '```json',
  '{',
  '  "a": 1',
  '}',
  '```',
  '',
  'Trailing paragraph.',
].join('\n')

describe('measureDocumentEdit', () => {
  it('reports no edit for identical documents', () => {
    expect(measureDocumentEdit(before, before)).toBeNull()
  })

  it('narrows the change to the span that actually differs', () => {
    const edit = measureDocumentEdit(before, after)
    expect(edit).not.toBeNull()
    // Everything before the span and after it is shared, so slicing it out of each document has to
    // leave two identical remainders.
    const span = edit as NonNullable<typeof edit>
    expect(before.slice(0, span.prefix)).toBe(after.slice(0, span.prefix))
    expect(before.slice(span.previousEnd)).toBe(after.slice(span.nextEnd))
  })

  it('treats a wholesale replacement as a single span covering everything', () => {
    expect(measureDocumentEdit('alpha', 'omega!')).toEqual({
      prefix: 0,
      previousEnd: 5,
      nextEnd: 6,
    })
  })

  it('does not let a shared prefix and suffix overlap', () => {
    // Both share 'aa' at each end, but only three characters exist in the shorter document, so the
    // prefix and suffix must not both claim the same ones.
    const edit = measureDocumentEdit('aaa', 'aaaaa')
    expect(edit).not.toBeNull()
    const span = edit as NonNullable<typeof edit>
    expect(span.prefix).toBeLessThanOrEqual(span.previousEnd)
    expect(span.prefix).toBeLessThanOrEqual(span.nextEnd)
  })
})

describe('mapCaretThroughEdit', () => {
  it('leaves the caret alone when nothing changed', () => {
    expect(mapCaretThroughEdit(before, before, 5)).toBe(5)
  })

  it('leaves a caret before the edited span untouched', () => {
    const caret = before.indexOf('# Title') + 3
    expect(mapCaretThroughEdit(before, after, caret)).toBe(caret)
  })

  it('shifts a caret after the edited span so it tracks the same text', () => {
    const caret = before.indexOf('Trailing paragraph.') + 4
    const mapped = mapCaretThroughEdit(before, after, caret)
    expect(mapped).toBe(after.indexOf('Trailing paragraph.') + 4)
    expect(after.slice(mapped, mapped + 6)).toBe(before.slice(caret, caret + 6))
  })

  it('keeps a caret at the very end at the very end', () => {
    expect(mapCaretThroughEdit(before, after, before.length)).toBe(after.length)
  })

  it('clamps a caret inside the rewritten span to the end of that span', () => {
    const caret = before.indexOf('{"a":1}') + 3
    const mapped = mapCaretThroughEdit(before, after, caret)
    expect(mapped).toBeGreaterThanOrEqual(0)
    expect(mapped).toBeLessThanOrEqual(after.length)
    // It must not run past the rewritten block into the trailing text.
    expect(mapped).toBeLessThanOrEqual(after.indexOf('Trailing paragraph.'))
  })

  it('handles growth and shrinkage symmetrically', () => {
    const caretAfter = after.indexOf('Trailing paragraph.') + 4
    expect(mapCaretThroughEdit(after, before, caretAfter)).toBe(
      before.indexOf('Trailing paragraph.') + 4
    )
  })

  it('never returns an offset outside the new value', () => {
    const cases: Array<[string, string, number]> = [
      ['abc', '', 3],
      ['', 'abc', 0],
      ['aaaa', 'aaa', 4],
      ['aaa', 'aaaa', 0],
      ['one\ntwo\n', 'one\n', 8],
    ]

    for (const [previous, next, caret] of cases) {
      const mapped = mapCaretThroughEdit(previous, next, caret)
      expect(mapped).toBeGreaterThanOrEqual(0)
      expect(mapped).toBeLessThanOrEqual(next.length)
    }
  })
})

describe('measureDocumentEditLines', () => {
  it('reports no edit for identical documents', () => {
    expect(measureDocumentEditLines(before, before)).toBeNull()
  })

  it('locates the rewritten block in both documents', () => {
    // `{"a":1}` is line 4 in both; it ends on line 4 before and line 6 after.
    expect(measureDocumentEditLines(before, after)).toEqual({
      startLine: 4,
      previousEndLine: 4,
      nextEndLine: 6,
    })
  })

  it('reports a single-line edit as starting and ending on that line', () => {
    expect(measureDocumentEditLines('one\ntwo\nthree', 'one\nTWO\nthree')).toEqual({
      startLine: 2,
      previousEndLine: 2,
      nextEndLine: 2,
    })
  })
})

describe('mapSourceLineThroughEdit', () => {
  it('leaves lines above the edit where they are', () => {
    expect(mapSourceLineThroughEdit(before, after, 1)).toBe(1)
    expect(mapSourceLineThroughEdit(before, after, 3)).toBe(3)
  })

  it('shifts lines below the edit by the change in line count', () => {
    // 'Trailing paragraph.' is line 7 before and line 9 after.
    expect(before.split('\n')[6]).toBe('Trailing paragraph.')
    expect(after.split('\n')[8]).toBe('Trailing paragraph.')
    expect(mapSourceLineThroughEdit(before, after, 7)).toBe(9)
  })

  it('pins a line inside the rewritten span to the start of that span', () => {
    expect(mapSourceLineThroughEdit(before, after, 4)).toBe(4)
  })

  it('shifts lines back up when the edit removes lines', () => {
    expect(mapSourceLineThroughEdit(after, before, 9)).toBe(7)
  })

  it('leaves every line alone when nothing changed', () => {
    for (let line = 1; line <= 7; line += 1) {
      expect(mapSourceLineThroughEdit(before, before, line)).toBe(line)
    }
  })

  it('never returns a line before the first', () => {
    expect(mapSourceLineThroughEdit('a\nb\nc\nd', 'a', 4)).toBeGreaterThanOrEqual(1)
    expect(mapSourceLineThroughEdit('a\nb\nc\nd', '', 4)).toBeGreaterThanOrEqual(1)
  })

  it('keeps a mapped line pointing at the same text', () => {
    // The property that matters: whatever was on the source line before the edit is on the mapped
    // line after it, for every line outside the rewritten span.
    const previousLines = before.split('\n')
    const nextLines = after.split('\n')
    const editLines = measureDocumentEditLines(before, after)
    expect(editLines).not.toBeNull()
    const span = editLines as NonNullable<typeof editLines>

    for (let line = 1; line <= previousLines.length; line += 1) {
      if (line >= span.startLine && line <= span.previousEndLine) continue
      const mapped = mapSourceLineThroughEdit(before, after, line)
      expect(nextLines[mapped - 1]).toBe(previousLines[line - 1])
    }
  })
})
