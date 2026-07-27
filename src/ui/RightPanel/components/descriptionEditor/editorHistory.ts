const KEYCODE_Y = 89
const KEYCODE_Z = 90

export type HistoryNavigation = 'undo' | 'redo'

export interface HistoryNavigationKey {
  readonly keyCode: number
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly shiftKey: boolean
  readonly altKey: boolean
}

export interface HistoryPlatform {
  readonly isMacLike: boolean
  readonly isWindows: boolean
}

export function resolveEditorPlatform(): HistoryPlatform {
  const platform =
    typeof navigator === 'undefined' || typeof navigator.platform !== 'string'
      ? ''
      : navigator.platform

  return {
    isMacLike: /(Mac|iPhone|iPod|iPad)/i.test(platform),
    isWindows: /Win/i.test(platform),
  }
}

/**
 * Mirrors the undo/redo chords react-simple-code-editor implements, so the host only adjusts the
 * caret for keystrokes the editor itself treats as history navigation.
 */
export function detectHistoryNavigation(
  event: HistoryNavigationKey,
  platform: HistoryPlatform
): HistoryNavigation | null {
  if (event.altKey) return null

  if (platform.isMacLike) {
    if (!event.metaKey || event.keyCode !== KEYCODE_Z) return null
    return event.shiftKey ? 'redo' : 'undo'
  }

  if (!event.ctrlKey) return null

  if (platform.isWindows) {
    if (event.keyCode === KEYCODE_Y) return 'redo'
    if (event.keyCode !== KEYCODE_Z) return null
    return event.shiftKey ? null : 'undo'
  }

  if (event.keyCode !== KEYCODE_Z) return null
  return event.shiftKey ? 'redo' : 'undo'
}

export interface HistoryRevision {
  readonly value: string
  readonly caret: number
}

function commonPrefixLength(left: string, right: string, limit: number): number {
  let length = 0
  while (length < limit && left.charCodeAt(length) === right.charCodeAt(length)) {
    length += 1
  }
  return length
}

function commonSuffixLength(left: string, right: string, limit: number): number {
  let length = 0
  while (
    length < limit &&
    left.charCodeAt(left.length - 1 - length) === right.charCodeAt(right.length - 1 - length)
  ) {
    length += 1
  }
  return length
}

/**
 * Caret offset for the span a history step just inserted or removed.
 *
 * react-simple-code-editor restores the caret that was recorded when the *target* history entry was
 * created, which is unrelated to the edit being reverted: undoing an edit made at the top of a
 * document can therefore drop the caret wherever the previous edit happened. Deriving the caret
 * from the changed span keeps undo and redo anchored to the text that actually moved.
 *
 * When the changed text is adjacent to identical characters (undoing a blank line between existing
 * blank lines, for example) its position is genuinely ambiguous, so the pre-step caret is carried
 * through the edit and clamped into the ambiguous span rather than snapping to one of its edges.
 *
 * Returns null when the two revisions are identical and the caret should be left alone.
 */
export function resolveHistoryCaretOffset(
  previous: HistoryRevision,
  nextValue: string
): number | null {
  const previousValue = previous.value
  if (previousValue === nextValue) return null

  const shortest = Math.min(previousValue.length, nextValue.length)

  // Maximising the common prefix pushes the change as late as possible.
  const latePrefix = commonPrefixLength(previousValue, nextValue, shortest)
  const lateSuffix = commonSuffixLength(previousValue, nextValue, shortest - latePrefix)

  // Maximising the common suffix pulls the change as early as possible.
  const earlySuffix = commonSuffixLength(previousValue, nextValue, shortest)

  const earliestCaret = nextValue.length - earlySuffix
  const latestCaret = nextValue.length - lateSuffix

  const carried = previous.caret + (nextValue.length - previousValue.length)
  return Math.max(earliestCaret, Math.min(latestCaret, carried))
}
