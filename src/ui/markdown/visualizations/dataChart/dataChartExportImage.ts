import {
  resolveVisualizationCaptureRoot,
  type MarkdownVisualizationImageExport,
} from '../exportImage'

export const DATA_CHART_EXPORT_HELP_TEXT = {
  downloadPng: 'Downloads PNG including legend, and the data table if expanded',
  copyPng: 'Copies PNG including legend, and the data table if expanded',
} as const

export const dataChartExportImage: MarkdownVisualizationImageExport = {
  helpText: DATA_CHART_EXPORT_HELP_TEXT,
  resolveCaptureRoot: (host) => {
    if (host.matches('[data-viz-export-root]')) return host
    const nested = host.querySelector('[data-viz-export-root]')
    return nested instanceof HTMLElement ? nested : host
  },
}

/**
 * Capture the chart figure (title, legend, plot, and expanded table when open).
 * Export action chrome is marked `data-export-ignore` and omitted by the filter.
 */
export function resolveDataChartCaptureRoot(host: HTMLElement): HTMLElement | null {
  return resolveVisualizationCaptureRoot({
    host,
    exportImage: dataChartExportImage,
  })
}
