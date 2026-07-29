import { describe, expect, it } from 'vitest'

import {
  findAdjacentMatchIndex,
  findMatches,
  getFindQueryError,
  isFindShortcut,
  isReplaceShortcut,
  replaceAllMatches,
  replaceMatchAt,
} from '../findReplace'

describe('findReplace helpers', () => {
  it('finds case-insensitive matches by default', () => {
    expect(findMatches('Alpha alpha ALPHA', 'alpha')).toEqual([
      { start: 0, end: 5 },
      { start: 6, end: 11 },
      { start: 12, end: 17 },
    ])
  })

  it('supports case-sensitive search', () => {
    expect(findMatches('Alpha alpha ALPHA', 'alpha', { caseSensitive: true })).toEqual([
      { start: 6, end: 11 },
    ])
  })

  it('returns no matches for an empty query', () => {
    expect(findMatches('abc', '')).toEqual([])
  })

  it('supports regular-expression search and skips zero-width matches', () => {
    expect(findMatches('a1 b22 c3', String.raw`\d+`, { regex: true })).toEqual([
      { start: 1, end: 2 },
      { start: 4, end: 6 },
      { start: 8, end: 9 },
    ])
    expect(
      findMatches('abc', 'a*', { regex: true }).every((match) => match.end > match.start)
    ).toBe(true)
  })

  it('reports invalid regular expressions', () => {
    expect(getFindQueryError('(', { regex: true })).toMatch(/invalid|unterminated|syntax/i)
    expect(getFindQueryError('alpha', { regex: true })).toBeNull()
    expect(getFindQueryError('(', {})).toBeNull()
  })

  it('advances and wraps match selection', () => {
    const matches = findMatches('one two one', 'one')
    expect(findAdjacentMatchIndex(matches, 0, 1)).toBe(0)
    expect(findAdjacentMatchIndex(matches, 1, 1)).toBe(1)
    expect(findAdjacentMatchIndex(matches, 10, 1)).toBe(0)
    expect(findAdjacentMatchIndex(matches, 8, -1)).toBe(0)
    expect(findAdjacentMatchIndex(matches, 0, -1)).toBe(1)
  })

  it('replaces a single match and reports the next caret', () => {
    expect(replaceMatchAt('one two one', { start: 0, end: 3 }, 'ONE')).toEqual({
      nextValue: 'ONE two one',
      nextCaret: 3,
    })
  })

  it('applies capture groups when replacing a regex match', () => {
    expect(
      replaceMatchAt('id:42', { start: 0, end: 5 }, 'num=$1', {
        regex: true,
        query: String.raw`id:(\d+)`,
      })
    ).toEqual({
      nextValue: 'num=42',
      nextCaret: 6,
    })
  })

  it('replaces all matches in one pass', () => {
    expect(replaceAllMatches('one two one', 'one', 'ONE')).toEqual({
      nextValue: 'ONE two ONE',
      count: 2,
    })
  })

  it('replaces all regex matches with capture-aware substitutions', () => {
    expect(replaceAllMatches('a1 b2', String.raw`([a-z])(\d)`, '$2$1', { regex: true })).toEqual({
      nextValue: '1a 2b',
      count: 2,
    })
  })

  it('does not apply zero-width regex matches during replace-all', () => {
    const matches = findMatches('ab', 'a*', { regex: true })
    expect(matches.every((match) => match.end > match.start)).toBe(true)
    expect(replaceAllMatches('ab', 'a*', 'X', { regex: true })).toEqual({
      nextValue: 'Xb',
      count: 1,
    })
  })

  it('detects find and replace shortcut chords', () => {
    expect(
      isFindShortcut({ key: 'f', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false })
    ).toBe(true)
    expect(
      isReplaceShortcut({ key: 'h', metaKey: false, ctrlKey: true, altKey: false, shiftKey: false })
    ).toBe(true)
    expect(
      isReplaceShortcut({ key: 'h', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false })
    ).toBe(false)
    expect(
      isReplaceShortcut({ key: 'f', metaKey: true, ctrlKey: false, altKey: true, shiftKey: false })
    ).toBe(true)
    expect(
      isFindShortcut({ key: 'f', metaKey: true, ctrlKey: false, altKey: true, shiftKey: false })
    ).toBe(false)
  })
})
