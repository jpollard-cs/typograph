import { PreviewActionButton } from '../PreviewActionButton'

import type { MarkdownVisualizationExportHelpText } from './exportImage'
import type { ReactNode } from 'react'

export interface VisualizationTableExportHelpText {
  readonly copyTable: string
  readonly downloadCsv: string
}

export interface VisualizationExportActionsProps {
  readonly className?: string
  readonly buttonClassName: string
  readonly helpText: MarkdownVisualizationExportHelpText
  readonly exportPending: 'download' | 'copy' | 'copy-table' | 'download-csv' | null
  readonly exportFeedback: string | null
  readonly onDownload: () => void
  readonly onCopy: () => void
  readonly downloadChildren?: ReactNode
  readonly copyChildren?: ReactNode
  readonly tableHelpText?: VisualizationTableExportHelpText
  readonly tableExportPending?: 'download' | 'copy' | 'copy-table' | 'download-csv' | null
  readonly onCopyTable?: () => void
  readonly onDownloadCsv?: () => void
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
  tableHelpText,
  tableExportPending,
  onCopyTable,
  onDownloadCsv,
}: VisualizationExportActionsProps) {
  const pending = tableExportPending ?? exportPending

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
      {tableHelpText && onCopyTable && (
        <PreviewActionButton
          className={buttonClassName}
          label={tableHelpText.copyTable}
          title={tableHelpText.copyTable}
          isPending={pending === 'copy-table'}
          pendingLabel="Copying…"
          onActivate={onCopyTable}
        >
          {exportFeedback === 'Copied table'
            ? 'Copied'
            : pending === 'copy-table'
              ? 'Copying…'
              : 'Copy table'}
        </PreviewActionButton>
      )}
      {tableHelpText && onDownloadCsv && (
        <PreviewActionButton
          className={buttonClassName}
          label={tableHelpText.downloadCsv}
          title={tableHelpText.downloadCsv}
          isPending={pending === 'download-csv'}
          pendingLabel="Downloading…"
          onActivate={onDownloadCsv}
        >
          {pending === 'download-csv' ? 'Downloading…' : 'Download CSV'}
        </PreviewActionButton>
      )}
    </div>
  )
}
