import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { shouldIncludeVisualizationExportNode } from '../../exportImage'
import {
  DATA_CHART_EXPORT_HELP_TEXT,
  DATA_CHART_TABLE_EXPORT_HELP_TEXT,
  resolveDataChartCaptureRoot,
  shouldIncludeDataChartExportNode,
} from '../dataChartExportImage'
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

const writeText = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))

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
    writeText.mockClear()
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
  })

  it('exposes PNG and table export actions with chart-specific help text', () => {
    render(<DataChartVisualization model={model} />)
    expect(
      screen.getByRole('button', { name: DATA_CHART_EXPORT_HELP_TEXT.downloadPng })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: DATA_CHART_EXPORT_HELP_TEXT.copyPng })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: DATA_CHART_TABLE_EXPORT_HELP_TEXT.copyTable })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: DATA_CHART_TABLE_EXPORT_HELP_TEXT.downloadCsv })
    ).toBeInTheDocument()
  })

  it('keeps export actions in the header flow so they do not overlay caption text', () => {
    const { container } = render(<DataChartVisualization model={model} />)
    const header = container.querySelector('.data-chart-header')
    const actions = container.querySelector('.data-chart-export-actions')
    const caption = container.querySelector('.data-chart-caption-copy')

    expect(header).not.toBeNull()
    expect(actions).not.toBeNull()
    expect(caption).not.toBeNull()
    expect(header?.contains(actions)).toBe(true)
    expect(header?.contains(caption)).toBe(true)
  })

  it('selects a capture root with legend and plot but omits the data table', () => {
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
    expect(shouldIncludeDataChartExportNode(details)).toBe(false)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('still omits the data table from PNG capture when expanded in the UI', () => {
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
    expect(shouldIncludeDataChartExportNode(details)).toBe(false)
    expect(resolveDataChartCaptureRoot(host)?.querySelector('table')).not.toBeNull()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('copies the series matrix as a markdown table', async () => {
    render(<DataChartVisualization model={model} />)
    fireEvent.click(
      screen.getByRole('button', { name: DATA_CHART_TABLE_EXPORT_HELP_TEXT.copyTable })
    )

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0]?.[0]).toBe(
      [
        '| Week | Production | Staging |',
        '| --- | --- | --- |',
        '| Week 1 | 12 | 20 |',
        '| Week 2 | 18 | 24 |',
      ].join('\n')
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Copied table')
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

  it('opens and closes fullscreen chart preview', async () => {
    render(<DataChartVisualization model={model} />)

    fireEvent.click(screen.getByLabelText('Open chart fullscreen preview'))

    await waitFor(() => {
      const dialog = screen.getByRole('dialog', { name: 'Chart fullscreen preview' })
      expect(dialog).toBeInTheDocument()
      expect(dialog.querySelector('.modal-content.maximized')).not.toBeNull()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Chart fullscreen preview' })
      ).not.toBeInTheDocument()
    })
  })
})
