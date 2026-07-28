import { PreviewActionButton } from '../PreviewActionButton'

import type { MarkdownVisualizationExportHelpText } from './exportImage'
import type { ReactNode } from 'react'

export interface VisualizationExportActionsProps {
  readonly className?: string
  readonly buttonClassName: string
  readonly helpText: MarkdownVisualizationExportHelpText
  readonly exportPending: 'download' | 'copy' | null
  readonly exportFeedback: string | null
  readonly onDownload: () => void
  readonly onCopy: () => void
  readonly downloadChildren?: ReactNode
  readonly copyChildren?: ReactNode
}

/**
 * Shared copy/download PNG controls for visualization plugins.
 * Help text comes from `resolveVisualizationExportHelpText(plugin.exportImage)`.
 */
export function VisualizationExportActions({
  className = 'viz-export-actions',
  buttonClassName,
  helpText,
  exportPending,
  exportFeedback,
  onDownload,
  onCopy,
  downloadChildren,
  copyChildren,
}: VisualizationExportActionsProps) {
  return (
    <div className={className} data-export-ignore>
      <PreviewActionButton
        className={buttonClassName}
        label={helpText.downloadPng}
        title={helpText.downloadPng}
        isPending={exportPending === 'download'}
        pendingLabel="Downloading…"
        onActivate={onDownload}
      >
        {downloadChildren ?? (exportPending === 'download' ? 'Downloading…' : 'Download PNG')}
      </PreviewActionButton>
      <PreviewActionButton
        className={buttonClassName}
        label={helpText.copyPng}
        title={helpText.copyPng}
        isPending={exportPending === 'copy'}
        pendingLabel="Copying…"
        onActivate={onCopy}
      >
        {copyChildren ??
          (exportFeedback === 'Copied PNG'
            ? 'Copied'
            : exportPending === 'copy'
              ? 'Copying…'
              : 'Copy PNG')}
      </PreviewActionButton>
    </div>
  )
}
