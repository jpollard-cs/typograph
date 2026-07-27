import { describe, expect, it } from 'vitest'

import {
  detectHistoryNavigation,
  mapCaretThroughEdit,
  resolveHistoryCaretOffset,
} from '../editorHistory'

import type { HistoryNavigationKey, HistoryPlatform } from '../editorHistory'

const MAC: HistoryPlatform = { isMacLike: true, isWindows: false }
const WINDOWS: HistoryPlatform = { isMacLike: false, isWindows: true }
const LINUX: HistoryPlatform = { isMacLike: false, isWindows: false }

const KEY_Z = 90
const KEY_Y = 89

function key(overrides: Partial<HistoryNavigationKey> = {}): HistoryNavigationKey {
  return {
    keyCode: KEY_Z,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...overrides,
  }
}

describe('detectHistoryNavigation', () => {
  it('maps the macOS undo and redo chords', () => {
    expect(detectHistoryNavigation(key({ metaKey: true }), MAC)).toBe('undo')
    expect(detectHistoryNavigation(key({ metaKey: true, shiftKey: true }), MAC)).toBe('redo')
  })

  it('ignores the control chords on macOS', () => {
    expect(detectHistoryNavigation(key({ ctrlKey: true }), MAC)).toBeNull()
  })

  it('maps the Windows undo and redo chords', () => {
    expect(detectHistoryNavigation(key({ ctrlKey: true }), WINDOWS)).toBe('undo')
    expect(detectHistoryNavigation(key({ ctrlKey: true, keyCode: KEY_Y }), WINDOWS)).toBe('redo')
  })

  it('does not treat Ctrl+Shift+Z as redo on Windows', () => {
    expect(detectHistoryNavigation(key({ ctrlKey: true, shiftKey: true }), WINDOWS)).toBeNull()
  })

  it('maps the Linux undo and redo chords', () => {
    expect(detectHistoryNavigation(key({ ctrlKey: true }), LINUX)).toBe('undo')
    expect(detectHistoryNavigation(key({ ctrlKey: true, shiftKey: true }), LINUX)).toBe('redo')
    expect(detectHistoryNavigation(key({ ctrlKey: true, keyCode: KEY_Y }), LINUX)).toBeNull()
  })

  it('ignores chords that carry Alt or lack a modifier', () => {
    expect(detectHistoryNavigation(key({ metaKey: true, altKey: true }), MAC)).toBeNull()
    expect(detectHistoryNavigation(key({ ctrlKey: true, altKey: true }), LINUX)).toBeNull()
    expect(detectHistoryNavigation(key(), MAC)).toBeNull()
    expect(detectHistoryNavigation(key(), LINUX)).toBeNull()
  })

  it('ignores unrelated keys', () => {
    expect(detectHistoryNavigation(key({ metaKey: true, keyCode: 65 }), MAC)).toBeNull()
    expect(detectHistoryNavigation(key({ ctrlKey: true, keyCode: 65 }), LINUX)).toBeNull()
  })
})

describe('resolveHistoryCaretOffset', () => {
  it('leaves the caret alone when the revision is unchanged', () => {
    expect(resolveHistoryCaretOffset({ value: 'same', caret: 2 }, 'same')).toBeNull()
  })

  it('returns the caret to where a blank line was inserted', () => {
    // Enter pressed at offset 1 produced 'a\n\n\nb'; undoing it must return to offset 1 rather than
    // snapping to either edge of the run of newlines.
    expect(resolveHistoryCaretOffset({ value: 'a\n\n\nb', caret: 2 }, 'a\n\nb')).toBe(1)
  })

  it('keeps a redone blank line after the re-inserted newline', () => {
    expect(resolveHistoryCaretOffset({ value: 'a\n\nb', caret: 1 }, 'a\n\n\nb')).toBe(2)
  })

  it('returns the caret to the insertion point when a typed word is undone', () => {
    expect(resolveHistoryCaretOffset({ value: 'hello world', caret: 11 }, 'hello ')).toBe(6)
  })

  it('moves the caret to the restored span when a deletion is undone', () => {
    expect(resolveHistoryCaretOffset({ value: 'ab', caret: 1 }, 'aXYZb')).toBe(4)
  })

  it('reveals a change that happened away from the current caret', () => {
    expect(resolveHistoryCaretOffset({ value: 'abcdefXghij', caret: 0 }, 'abcdefghij')).toBe(6)
  })

  it('handles revisions that become empty or start from empty', () => {
    expect(resolveHistoryCaretOffset({ value: 'abc', caret: 3 }, '')).toBe(0)
    expect(resolveHistoryCaretOffset({ value: '', caret: 0 }, 'abc')).toBe(3)
  })

  it('never returns an offset outside the restored revision', () => {
    const revisions: Array<[string, number, string]> = [
      ['aaaa', 4, 'aaa'],
      ['aaa', 0, 'aaaa'],
      ['line one\nline two\n', 18, 'line one\n'],
      ['x', 1, 'x\n\n\n\n'],
    ]

    for (const [value, caret, next] of revisions) {
      const offset = resolveHistoryCaretOffset({ value, caret }, next)
      expect(offset).not.toBeNull()
      expect(offset ?? -1).toBeGreaterThanOrEqual(0)
      expect(offset ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(next.length)
    }
  })
})

describe('mapCaretThroughEdit', () => {
  // Formatting the fenced block in the middle of this document is the motivating case.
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
