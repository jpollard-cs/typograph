export interface FindMatch {
  readonly start: number
  readonly end: number
}

export interface FindOptions {
  readonly caseSensitive?: boolean
}

function normalizeForSearch(value: string, caseSensitive: boolean): string {
  return caseSensitive ? value : value.toLocaleLowerCase()
}

/**
 * Collect every non-overlapping occurrence of `query` in `haystack`.
 * Empty queries yield no matches (avoids infinite zero-width loops).
 */
export function findMatches(
  haystack: string,
  query: string,
  options: FindOptions = {}
): readonly FindMatch[] {
  if (!query) return []

  const caseSensitive = options.caseSensitive === true
  const source = normalizeForSearch(haystack, caseSensitive)
  const needle = normalizeForSearch(query, caseSensitive)
  const matches: FindMatch[] = []
  let from = 0

  while (from <= source.length - needle.length) {
    const start = source.indexOf(needle, from)
    if (start < 0) break
    const end = start + query.length
    matches.push({ start, end })
    from = Math.max(start + 1, end)
  }

  return matches
}

/**
 * Pick the next/previous match relative to a caret/selection start.
 * `direction: 1` wraps forward; `-1` wraps backward.
 */
export function findAdjacentMatchIndex(
  matches: readonly FindMatch[],
  fromOffset: number,
  direction: 1 | -1
): number {
  if (matches.length === 0) return -1

  if (direction === 1) {
    const next = matches.findIndex((match) => match.start >= fromOffset)
    return next >= 0 ? next : 0
  }

  for (let index = matches.length - 1; index >= 0; index -= 1) {
    if (matches[index].start < fromOffset) return index
  }
  return matches.length - 1
}

export function replaceMatchAt(
  haystack: string,
  match: FindMatch,
  replacement: string
): { readonly nextValue: string; readonly nextCaret: number } {
  const nextValue = `${haystack.slice(0, match.start)}${replacement}${haystack.slice(match.end)}`
  return {
    nextValue,
    nextCaret: match.start + replacement.length,
  }
}

export function replaceAllMatches(
  haystack: string,
  query: string,
  replacement: string,
  options: FindOptions = {}
): { readonly nextValue: string; readonly count: number } {
  const matches = findMatches(haystack, query, options)
  if (matches.length === 0) return { nextValue: haystack, count: 0 }

  let nextValue = ''
  let cursor = 0
  for (const match of matches) {
    nextValue += haystack.slice(cursor, match.start)
    nextValue += replacement
    cursor = match.end
  }
  nextValue += haystack.slice(cursor)
  return { nextValue, count: matches.length }
}

export function isFindShortcut(event: {
  readonly key: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
}): boolean {
  if (event.altKey || event.shiftKey) return false
  const key = event.key.toLowerCase()
  if (key !== 'f') return false
  return event.metaKey || event.ctrlKey
}

export function isReplaceShortcut(event: {
  readonly key: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
}): boolean {
  // Prefer Ctrl/Cmd+H on non-mac platforms; on macOS Cmd+H hides the window, so
  // also accept Ctrl/Cmd+Alt+F as an explicit replace chord.
  const key = event.key.toLowerCase()
  const mod = event.metaKey || event.ctrlKey
  if (!mod) return false
  if (key === 'h' && !event.altKey && !event.shiftKey) return true
  if (key === 'f' && event.altKey && !event.shiftKey) return true
  return false
}
