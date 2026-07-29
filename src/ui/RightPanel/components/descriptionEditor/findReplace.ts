export interface FindMatch {
  readonly start: number
  readonly end: number
}

export interface FindOptions {
  readonly caseSensitive?: boolean
  readonly regex?: boolean
}

function normalizeForSearch(value: string, caseSensitive: boolean): string {
  // Prefer toLowerCase over toLocaleLowerCase for more stable ASCII-oriented matching.
  // Some Unicode case mappings can still change length; offsets assume typical 1:1 folds.
  return caseSensitive ? value : value.toLowerCase()
}

function compileFindRegExp(query: string, options: FindOptions, global: boolean): RegExp | null {
  try {
    const flags = `${global ? 'g' : ''}${options.caseSensitive === true ? '' : 'i'}`
    return new RegExp(query, flags)
  } catch {
    return null
  }
}

/** Returns an error message when regex mode is on and the pattern cannot be compiled. */
export function getFindQueryError(query: string, options: FindOptions = {}): string | null {
  if (!options.regex || !query) return null
  try {
    void new RegExp(query, options.caseSensitive === true ? 'g' : 'gi')
    return null
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid regular expression'
  }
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

  if (options.regex === true) {
    const expression = compileFindRegExp(query, options, true)
    if (!expression) return []

    const matches: FindMatch[] = []
    let match = expression.exec(haystack)
    while (match) {
      if (match[0].length === 0) {
        expression.lastIndex = match.index + 1
        match = expression.exec(haystack)
        continue
      }
      matches.push({ start: match.index, end: match.index + match[0].length })
      match = expression.exec(haystack)
    }
    return matches
  }

  const caseSensitive = options.caseSensitive === true
  const source = normalizeForSearch(haystack, caseSensitive)
  const needle = normalizeForSearch(query, caseSensitive)
  const matches: FindMatch[] = []
  let from = 0

  while (from <= source.length - needle.length) {
    const start = source.indexOf(needle, from)
    if (start < 0) break
    const end = start + needle.length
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
  replacement: string,
  options: FindOptions & { readonly query?: string } = {}
): { readonly nextValue: string; readonly nextCaret: number } {
  const matchedText = haystack.slice(match.start, match.end)
  let inserted = replacement

  if (options.regex === true && options.query) {
    const expression = compileFindRegExp(options.query, options, false)
    if (expression) {
      inserted = matchedText.replace(expression, replacement)
    }
  }

  const nextValue = `${haystack.slice(0, match.start)}${inserted}${haystack.slice(match.end)}`
  return {
    nextValue,
    nextCaret: match.start + inserted.length,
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

  if (options.regex === true) {
    // Walk the same non-zero-width matches findMatches reports. Global String.replace
    // would also hit zero-width matches (e.g. a*, ^) and disagree with count/navigation.
    const expression = compileFindRegExp(query, options, false)
    if (!expression) return { nextValue: haystack, count: 0 }

    let nextValue = ''
    let cursor = 0
    for (const match of matches) {
      nextValue += haystack.slice(cursor, match.start)
      const matchedText = haystack.slice(match.start, match.end)
      nextValue += matchedText.replace(expression, replacement)
      cursor = match.end
    }
    nextValue += haystack.slice(cursor)
    return { nextValue, count: matches.length }
  }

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
  // Ctrl+H for replace on non-mac-style chords. Avoid Cmd+H — macOS uses it to hide the window.
  // Also accept Ctrl/Cmd+Alt+F as an explicit replace chord.
  const key = event.key.toLowerCase()
  if (key === 'h' && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    return true
  }
  if (key === 'f' && (event.metaKey || event.ctrlKey) && event.altKey && !event.shiftKey) {
    return true
  }
  return false
}
