import type { UnsupportedMarkdownPreview } from './previewPolicy'

interface MarkdownPreviewLimitNoticeProps {
  readonly assessment: UnsupportedMarkdownPreview
}

export function MarkdownPreviewLimitNotice({ assessment }: MarkdownPreviewLimitNoticeProps) {
  return (
    <div className="markdown-preview-limit-notice" role="status">
      <strong>Preview unavailable for this document</strong>
      <p>
        Editing remains available. Preview is temporarily limited to{' '}
        {assessment.maxCharacters.toLocaleString()} characters or{' '}
        {assessment.maxLines.toLocaleString()} lines.
      </p>
      <p className="markdown-preview-limit-measurement">
        This document has {assessment.characterCount.toLocaleString()} characters and{' '}
        {assessment.lineCount.toLocaleString()} lines.
      </p>
    </div>
  )
}
