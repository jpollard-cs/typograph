/**
 * Positional bookkeeping for programmatic rewrites of the markdown document.
 *
 * Anything that replaces the document without the user typing (the code block Format action today,
 * task list toggles or other plugin-driven preview edits later) invalidates every offset and line
 * number the editor is holding: the caret, the line at the top of each pane, the anchors the scroll
 * sync was built from. These helpers translate those positions from the old document to the new one
 * so callers can put the view back where it was.
 *
 * Every edit is treated as a single replaced span, found by trimming the common prefix and suffix.
 * That is exact for the localized rewrites this path is for, and degrades to "the whole document
 * changed" for anything larger, which is the honest answer when the text no longer corresponds.
 */

export interface DocumentEditSpan {
  /** Characters shared by both documents before the change. */
  readonly prefix: number
  /** Offset just past the changed span in the previous document. */
  readonly previousEnd: number
  /** Offset just past the changed span in the next document. */
  readonly nextEnd: number
}

export function commonPrefixLength(left: string, right: string, limit: number): number {
  let length = 0
  while (length < limit && left.charCodeAt(length) === right.charCodeAt(length)) {
    length += 1
  }
  return length
}

export function commonSuffixLength(left: string, right: string, limit: number): number {
  let length = 0
  while (
    length < limit &&
    left.charCodeAt(left.length - 1 - length) === right.charCodeAt(right.length - 1 - length)
  ) {
    length += 1
  }
  return length
}

/** Returns null when the documents are identical and nothing needs remapping. */
export function measureDocumentEdit(
  previousValue: string,
  nextValue: string
): DocumentEditSpan | null {
  if (previousValue === nextValue) return null

  const shortest = Math.min(previousValue.length, nextValue.length)
  const prefix = commonPrefixLength(previousValue, nextValue, shortest)
  const suffix = commonSuffixLength(previousValue, nextValue, shortest - prefix)

  return {
    prefix,
    previousEnd: previousValue.length - suffix,
    nextEnd: nextValue.length - suffix,
  }
}

/**
 * Caret offset that keeps pointing at the same text after a programmatic edit.
 *
 * This is the opposite intent to `resolveHistoryCaretOffset`: undo and redo should reveal what they
 * changed, whereas an edit the user triggered from the preview should leave the caret on whatever
 * it was already on. A caret after the edited span is shifted by the length change so it tracks the
 * same characters, a caret before it is untouched, and a caret inside the rewritten span is clamped
 * to the end of that span because its old offset no longer refers to anything meaningful.
 */
export function mapCaretThroughEdit(
  previousValue: string,
  nextValue: string,
  caret: number
): number {
  const edit = measureDocumentEdit(previousValue, nextValue)
  if (!edit) return caret

  if (caret <= edit.prefix) return caret
  if (caret >= edit.previousEnd) return caret + (nextValue.length - previousValue.length)
  return Math.min(caret, edit.nextEnd)
}

function lineNumberAtOffset(value: string, offset: number): number {
  const limit = Math.max(0, Math.min(offset, value.length))
  let line = 1
  for (let index = 0; index < limit; index += 1) {
    if (value.charCodeAt(index) === 10) line += 1
  }
  return line
}

/** The same span as `measureDocumentEdit`, expressed in 1-based source lines. */
export interface DocumentEditLines {
  /** First line the edit touches. Identical in both documents, since nothing above it moved. */
  readonly startLine: number
  /** Last line the edit touches in the previous document. */
  readonly previousEndLine: number
  /** Last line the edit touches in the next document. */
  readonly nextEndLine: number
}

export function measureDocumentEditLines(
  previousValue: string,
  nextValue: string
): DocumentEditLines | null {
  const edit = measureDocumentEdit(previousValue, nextValue)
  if (!edit) return null

  return {
    startLine: lineNumberAtOffset(previousValue, edit.prefix),
    previousEndLine: lineNumberAtOffset(previousValue, edit.previousEnd),
    nextEndLine: lineNumberAtOffset(nextValue, edit.nextEnd),
  }
}

/**
 * The 1-based source line that holds the same content after a programmatic edit.
 *
 * Used to keep a pane looking at the text it was looking at: an edit above the viewport shifts
 * every line below it, so restoring a raw scroll offset would silently show different content. A
 * line inside the rewritten span collapses to the first line of that span, which keeps the edited
 * block itself pinned rather than tracking text that no longer exists.
 */
export function mapSourceLineThroughEdit(
  previousValue: string,
  nextValue: string,
  sourceLine: number
): number {
  const lines = measureDocumentEditLines(previousValue, nextValue)
  if (!lines) return sourceLine

  if (sourceLine <= lines.startLine) return sourceLine
  if (sourceLine <= lines.previousEndLine) return lines.startLine
  return Math.max(1, sourceLine + (lines.nextEndLine - lines.previousEndLine))
}
