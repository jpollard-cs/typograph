import { diff3Merge } from 'node-diff3'

import type { MarkdownMergeHunk } from './types'

export const MAX_MARKDOWN_MERGE_CHARACTERS = 1_000_000
export const MAX_MARKDOWN_MERGE_LINE_PAIRS = 4_000_000

export interface MarkdownTextMergeConflict {
  readonly base: MarkdownMergeHunk
  readonly ours: MarkdownMergeHunk
  readonly theirs: MarkdownMergeHunk
}

export type MarkdownTextMergeResult =
  | { readonly markdown: string; readonly status: 'merged' }
  | {
      readonly conflicts: readonly MarkdownTextMergeConflict[]
      readonly markdown: string
      readonly status: 'needs-review'
    }
  | { readonly status: 'limit-exceeded' }

function linesWithEndings(markdown: string): string[] {
  return markdown.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) ?? []
}

function hunk(lines: string[], startIndex: number): MarkdownMergeHunk {
  return {
    lineCount: lines.length,
    startLine: startIndex + 1,
    text: lines.join(''),
  }
}

function exceedsMergeBudget({
  base,
  ours,
  theirs,
}: {
  readonly base: string
  readonly ours: string
  readonly theirs: string
}): boolean {
  return base.length + ours.length + theirs.length > MAX_MARKDOWN_MERGE_CHARACTERS
}

export function mergeMarkdownText({
  base,
  ours,
  theirs,
}: {
  readonly base: string
  readonly ours: string
  readonly theirs: string
}): MarkdownTextMergeResult {
  if (exceedsMergeBudget({ base, ours, theirs })) return { status: 'limit-exceeded' }

  const baseLines = linesWithEndings(base)
  const ourLines = linesWithEndings(ours)
  const theirLines = linesWithEndings(theirs)
  const linePairs = baseLines.length * (ourLines.length + theirLines.length)
  if (linePairs > MAX_MARKDOWN_MERGE_LINE_PAIRS) return { status: 'limit-exceeded' }

  const regions = diff3Merge(ourLines, baseLines, theirLines, {
    excludeFalseConflicts: true,
  })
  const conflicts: MarkdownTextMergeConflict[] = []
  let markdown = ''

  regions.forEach((region) => {
    if (region.ok) {
      markdown += region.ok.join('')
      return
    }
    if (!region.conflict) throw new Error('Markdown diff3 produced an empty merge region')

    markdown += region.conflict.a.join('')
    conflicts.push({
      base: hunk(region.conflict.o, region.conflict.oIndex),
      ours: hunk(region.conflict.a, region.conflict.aIndex),
      theirs: hunk(region.conflict.b, region.conflict.bIndex),
    })
  })

  return conflicts.length === 0
    ? { markdown, status: 'merged' }
    : { conflicts, markdown, status: 'needs-review' }
}
