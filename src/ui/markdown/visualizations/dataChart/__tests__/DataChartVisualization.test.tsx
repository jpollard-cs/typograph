import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { shouldIncludeVisualizationExportNode } from '../../exportImage'
import { DATA_CHART_EXPORT_HELP_TEXT, resolveDataChartCaptureRoot } from '../dataChartExportImage'
import DataChartVisualization from '../DataChartVisualization'

const chartHandle = vi.hoisted(() => ({
  clearFocus: vi.fn(),
  destroy: vi.fn(),
  exportPngBlob: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
  focusPoint: vi.fn(),
  refreshTheme: vi.fn(),
  setSeriesVisible: vi.fn(),
  withExportResolution: vi.fn(async (_scale: number, run: () => Promise<unknown>) => run()),
}))

vi.mock('../chartJsAdapter', () => ({
  createDataChart: vi.fn(() => chartHandle),
}))

const model = {
  version: '1.0' as const,
  type: 'line' as const,
  title: 'Deployments',
  description: 'Successful deployments by week.',
  axes: { x: { label: 'Week' }, y: { label: 'Deployments' } },
  labels: ['Week 1', 'Week 2'],
  series: [
    { id: 'production', label: 'Production', values: [12, 18] },
    { id: 'staging', label: 'Staging', values: [20, 24] },
  ],
}

describe('DataChartVisualization', () => {
  beforeEach(() => {
    Object.values(chartHandle).forEach((mock) => mock.mockClear())
  })

  it('exposes download and copy PNG actions with legend/table help text', () => {
    render(<DataChartVisualization model={model} />)
    const download = screen.getByRole('button', { name: DATA_CHART_EXPORT_HELP_TEXT.downloadPng })
    const copy = screen.getByRole('button', { name: DATA_CHART_EXPORT_HELP_TEXT.copyPng })
    expect(download).toBeInTheDocument()
    expect(copy).toBeInTheDocument()
    expect(download).toHaveAttribute('title', DATA_CHART_EXPORT_HELP_TEXT.downloadPng)
    expect(copy).toHaveAttribute('title', DATA_CHART_EXPORT_HELP_TEXT.copyPng)
  })

  it('selects a capture root that includes the legend and omits collapsed tables', () => {
    const { container } = render(<DataChartVisualization model={model} />)
    const host = container.querySelector('[data-viz-export-root]')
    if (!(host instanceof HTMLElement)) throw new Error('Expected export root')

    const captureRoot = resolveDataChartCaptureRoot(host)
    expect(captureRoot).toBe(host)
    expect(captureRoot?.querySelector('.data-chart-series')).not.toBeNull()
    expect(captureRoot?.querySelector('.data-chart-canvas-frame')).not.toBeNull()

    const details = captureRoot?.querySelector('details')
    if (!(details instanceof HTMLDetailsElement)) throw new Error('Expected details')
    expect(details.open).toBe(false)
    expect(shouldIncludeVisualizationExportNode(details)).toBe(false)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('includes the expanded data table in the capture root selection', () => {
    const { container } = render(<DataChartVisualization model={model} />)
    const host = container.querySelector('[data-viz-export-root]')
    if (!(host instanceof HTMLElement)) throw new Error('Expected export root')
    const details = host.querySelector('details')
    if (!(details instanceof HTMLDetailsElement)) throw new Error('Expected details')

    act(() => {
      details.open = true
      fireEvent(details, new Event('toggle'))
    })

    expect(shouldIncludeVisualizationExportNode(details)).toBe(true)
    expect(resolveDataChartCaptureRoot(host)?.querySelector('table')).not.toBeNull()
    expect(screen.getByRole('table')).toBeInTheDocument()
    // In-app `.data-chart-table-scroll` may scroll; PNG capture expands overflow on the clone
    // (see expandOverflowForExportClone) so all rows are included when the table is open.
    expect(host.querySelector('.data-chart-table-scroll')).not.toBeNull()
  })

  it('offers keyboard navigation across points and visible series', () => {
    render(<DataChartVisualization model={model} />)
    const canvas = screen.getByRole('img', { name: /Deployments/ })

    fireEvent.focus(canvas)
    expect(chartHandle.focusPoint).toHaveBeenLastCalledWith({ seriesIndex: 0, dataIndex: 0 })

    fireEvent.keyDown(canvas, { key: 'ArrowRight' })
    expect(chartHandle.focusPoint).toHaveBeenLastCalledWith({ seriesIndex: 0, dataIndex: 1 })

    fireEvent.keyDown(canvas, { key: 'ArrowDown' })
    expect(chartHandle.focusPoint).toHaveBeenLastCalledWith({ seriesIndex: 1, dataIndex: 1 })
    expect(screen.getByText('Week 2, Staging: 24')).toHaveAttribute('aria-live', 'polite')

    fireEvent.blur(canvas)
    expect(chartHandle.clearFocus).toHaveBeenCalled()
    fireEvent.focus(canvas)
    expect(chartHandle.focusPoint).toHaveBeenLastCalledWith({ seriesIndex: 1, dataIndex: 1 })
  })

  it('uses checkboxes to update series visibility', async () => {
    render(<DataChartVisualization model={model} />)
    await waitFor(() => expect(chartHandle.setSeriesVisible).toHaveBeenCalledTimes(2))
    chartHandle.setSeriesVisible.mockClear()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Production' }))

    await waitFor(() => {
      expect(chartHandle.setSeriesVisible).toHaveBeenCalledWith({
        seriesIndex: 0,
        visible: false,
      })
    })
  })

  it('materializes the semantic table only when requested', () => {
    const { container } = render(<DataChartVisualization model={model} />)
    const details = container.querySelector('details')
    if (!(details instanceof HTMLDetailsElement)) throw new Error('Expected chart details element')

    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    act(() => {
      details.open = true
      fireEvent(details, new Event('toggle'))
    })

    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Production' })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Week 2' })).toBeInTheDocument()
  })
})
