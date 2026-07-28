import { describe, expect, it } from 'vitest'

import {
  DATA_CHART_EXPORT_HELP_TEXT,
  shouldIncludeDataChartExportNode,
} from '../dataChart/dataChartExportImage'
import {
  DEFAULT_VISUALIZATION_EXPORT_HELP_TEXT,
  buildVisualizationPngBlob,
  resolveVisualizationCaptureRoot,
  resolveVisualizationExportHelpText,
  shouldIncludeVisualizationExportNode,
} from '../exportImage'

describe('visualization exportImage helpers', () => {
  it('uses default help text when a plugin does not override', () => {
    expect(resolveVisualizationExportHelpText()).toEqual(DEFAULT_VISUALIZATION_EXPORT_HELP_TEXT)
    expect(resolveVisualizationExportHelpText({})).toEqual(DEFAULT_VISUALIZATION_EXPORT_HELP_TEXT)
  })

  it('merges partial plugin help text overrides', () => {
    expect(
      resolveVisualizationExportHelpText({
        helpText: { downloadPng: 'Download diagram as PNG' },
      })
    ).toEqual({
      downloadPng: 'Download diagram as PNG',
      copyPng: DEFAULT_VISUALIZATION_EXPORT_HELP_TEXT.copyPng,
    })

    expect(
      resolveVisualizationExportHelpText({
        helpText: DATA_CHART_EXPORT_HELP_TEXT,
      })
    ).toEqual(DATA_CHART_EXPORT_HELP_TEXT)
  })

  it('resolves capture roots from data-viz-export-root markers', () => {
    const host = document.createElement('div')
    const root = document.createElement('div')
    root.setAttribute('data-viz-export-root', '')
    host.appendChild(root)

    expect(resolveVisualizationCaptureRoot({ host })).toBe(root)
    expect(
      resolveVisualizationCaptureRoot({
        host,
        exportImage: { resolveCaptureRoot: () => host },
      })
    ).toBe(host)
  })

  it('omits ignored nodes and collapsed details from export filters', () => {
    const ignored = document.createElement('div')
    ignored.setAttribute('data-export-ignore', '')
    expect(shouldIncludeVisualizationExportNode(ignored)).toBe(false)

    const details = document.createElement('details')
    expect(shouldIncludeVisualizationExportNode(details)).toBe(false)
    details.open = true
    expect(shouldIncludeVisualizationExportNode(details)).toBe(true)
  })

  it('lets chart plugins omit the data table even when expanded', () => {
    const details = document.createElement('details')
    details.className = 'data-chart-table-details'
    details.open = true
    expect(shouldIncludeVisualizationExportNode(details)).toBe(true)
    expect(shouldIncludeDataChartExportNode(details)).toBe(false)
  })

  it('delegates PNG export to a plugin exportPngBlob hook when provided', async () => {
    const host = document.createElement('div')
    const blob = new Blob(['plugin-png'], { type: 'image/png' })

    await expect(
      buildVisualizationPngBlob({
        host,
        exportImage: {
          exportPngBlob: () => Promise.resolve(blob),
        },
        scale: 2,
      })
    ).resolves.toBe(blob)
  })
})
