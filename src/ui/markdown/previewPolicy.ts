export const MAX_MARKDOWN_PREVIEW_CHARACTERS = 100_000
export const MAX_MARKDOWN_PREVIEW_LINES = 4_000

interface MarkdownPreviewMeasurements {
  readonly characterCount: number
  readonly lineCount: number
}

export interface SupportedMarkdownPreview extends MarkdownPreviewMeasurements {
  readonly supported: true
}

export interface UnsupportedMarkdownPreview extends MarkdownPreviewMeasurements {
  readonly supported: false
  readonly maxCharacters: number
  readonly maxLines: number
}

export type MarkdownPreviewAssessment = SupportedMarkdownPreview | UnsupportedMarkdownPreview

function countLines(markdown: string): number {
  let lineCount = 1
  for (let index = 0; index < markdown.length; index += 1) {
    if (markdown.charCodeAt(index) === 10) lineCount += 1
  }
  return lineCount
}

export function assessMarkdownPreview(markdown: string): MarkdownPreviewAssessment {
  const characterCount = markdown.length
  const lineCount = countLines(markdown)

  if (
    characterCount <= MAX_MARKDOWN_PREVIEW_CHARACTERS &&
    lineCount <= MAX_MARKDOWN_PREVIEW_LINES
  ) {
    return { supported: true, characterCount, lineCount }
  }

  return {
    supported: false,
    characterCount,
    lineCount,
    maxCharacters: MAX_MARKDOWN_PREVIEW_CHARACTERS,
    maxLines: MAX_MARKDOWN_PREVIEW_LINES,
  }
}
