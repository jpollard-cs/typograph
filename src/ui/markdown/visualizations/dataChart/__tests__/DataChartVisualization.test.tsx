import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import DataChartVisualization from '../DataChartVisualization'

const chartHandle = vi.hoisted(() => ({
  clearFocus: vi.fn(),
  destroy: vi.fn(),
  focusPoint: vi.fn(),
  refreshTheme: vi.fn(),
  setSeriesVisible: vi.fn(),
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
