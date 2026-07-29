import { CopyVisualizationShareLinkButton } from '../../share/CopyVisualizationShareLinkButton'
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
  /** Optional controls rendered before download/copy (e.g. fullscreen). */
  readonly leadingActions?: ReactNode
  /** When set, render Share icon that opens ShareUrlModal in viz mode. */
  readonly shareBlock?: string | null
  readonly shareVisualizationLabel?: string
}

/**
 * Shared visualization action chrome — icon-only toolbar for PNG/table/share actions.
 * Hosts should place this in document flow beside the caption (not as an overlay).
 * Labels live in aria-label / title tooltips; status feedback is shown nearby by the host.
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
  leadingActions,
  shareBlock,
  shareVisualizationLabel,
}: VisualizationExportActionsProps) {
  const pending = tableExportPending ?? exportPending

  return (
    <div className={className} data-export-ignore>
      {leadingActions}
      <PreviewActionButton
        className={buttonClassName}
        label={helpText.downloadPng}
        title={helpText.downloadPng}
        isPending={exportPending === 'download'}
        pendingLabel="Downloading…"
        onActivate={onDownload}
      >
        {downloadChildren ?? (
          <i
            className={`fa-solid ${exportPending === 'download' ? 'fa-spinner fa-spin' : 'fa-download'}`}
            aria-hidden="true"
          />
        )}
      </PreviewActionButton>
      <PreviewActionButton
        className={buttonClassName}
        label={helpText.copyPng}
        title={helpText.copyPng}
        isPending={exportPending === 'copy'}
        pendingLabel="Copying…"
        onActivate={onCopy}
      >
        {copyChildren ?? (
          <i
            className={`fa-solid ${
              exportFeedback === 'Copied PNG'
                ? 'fa-check'
                : exportPending === 'copy'
                  ? 'fa-spinner fa-spin'
                  : 'fa-copy'
            }`}
            aria-hidden="true"
          />
        )}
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
          <i
            className={`fa-solid ${
              exportFeedback === 'Copied table'
                ? 'fa-check'
                : pending === 'copy-table'
                  ? 'fa-spinner fa-spin'
                  : 'fa-table'
            }`}
            aria-hidden="true"
          />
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
          <i
            className={`fa-solid ${pending === 'download-csv' ? 'fa-spinner fa-spin' : 'fa-file-csv'}`}
            aria-hidden="true"
          />
        </PreviewActionButton>
      )}
      {shareBlock !== undefined && (
        <CopyVisualizationShareLinkButton
          className={buttonClassName}
          block={shareBlock}
          visualizationLabel={shareVisualizationLabel}
          variant="icon"
        />
      )}
    </div>
  )
}
