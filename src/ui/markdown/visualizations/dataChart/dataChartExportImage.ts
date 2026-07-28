import {
  resolveVisualizationCaptureRoot,
  shouldIncludeVisualizationExportNode,
  type MarkdownVisualizationImageExport,
} from '../exportImage'

export const DATA_CHART_EXPORT_HELP_TEXT = {
  downloadPng: 'Downloads PNG of the chart and legend',
  copyPng: 'Copies PNG of the chart and legend',
} as const

export const DATA_CHART_TABLE_EXPORT_HELP_TEXT = {
  copyTable: 'Copy data table as Markdown',
  downloadCsv: 'Download data table as CSV',
} as const

/** PNG captures exclude the collapsible data table; use table export actions instead. */
export function shouldIncludeDataChartExportNode(node: Node): boolean {
  if (!shouldIncludeVisualizationExportNode(node)) return false
  if (node instanceof Element && node.classList.contains('data-chart-table-details')) return false
  return true
}

export const dataChartExportImage: MarkdownVisualizationImageExport = {
  helpText: DATA_CHART_EXPORT_HELP_TEXT,
  shouldIncludeExportNode: shouldIncludeDataChartExportNode,
  resolveCaptureRoot: (host) => {
    if (host.matches('[data-viz-export-root]')) return host
    const nested = host.querySelector('[data-viz-export-root]')
    return nested instanceof HTMLElement ? nested : host
  },
}

/**
 * Capture the chart figure (title, legend, and plot). The data table is omitted;
 * export action chrome is marked `data-export-ignore` and omitted by the filter.
 */
export function resolveDataChartCaptureRoot(host: HTMLElement): HTMLElement | null {
  return resolveVisualizationCaptureRoot({
    host,
    exportImage: dataChartExportImage,
  })
}
