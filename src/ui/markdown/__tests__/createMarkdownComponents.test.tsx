import { render, screen } from '@testing-library/react'
import ReactMarkdown from 'react-markdown'
import { describe, expect, it, vi } from 'vitest'

import { createMarkdownComponents } from '../createMarkdownComponents'

const chartHandle = vi.hoisted(() => ({
  clearFocus: vi.fn(),
  destroy: vi.fn(),
  focusPoint: vi.fn(),
  refreshTheme: vi.fn(),
  setSeriesVisible: vi.fn(),
}))

vi.mock('../visualizations/dataChart/chartJsAdapter', () => ({
  createDataChart: vi.fn(() => chartHandle),
}))

const components = createMarkdownComponents({
  mermaid: { className: 'mermaid-test', theme: 'default' },
})

function chartMarkdown(input: Record<string, unknown>): string {
  return ['```typograph-chart', JSON.stringify(input), '```'].join('\n')
}

const chart = {
  version: '1.0',
  type: 'line',
  title: 'Deployments',
  description: 'Successful deployments by week.',
  axes: { x: { label: 'Week' }, y: { label: 'Deployments' } },
  labels: ['Week 1', 'Week 2'],
  series: [{ id: 'production', label: 'Production', values: [12, 18] }],
}

describe('createMarkdownComponents', () => {
  it('dispatches a namespaced visualization language without a pre wrapper', async () => {
    const { container } = render(
      <ReactMarkdown components={components}>{chartMarkdown(chart)}</ReactMarkdown>
    )

    expect(await screen.findByRole('img', { name: /Deployments/ })).toBeInTheDocument()
    expect(container.querySelector('pre .markdown-data-chart')).toBeNull()
    expect(container.querySelector('.markdown-data-chart')).not.toBeNull()
  })

  it('renders schema failures in place without loading a chart canvas', () => {
    render(
      <ReactMarkdown components={components}>
        {chartMarkdown({ ...chart, version: '2.0' })}
      </ReactMarkdown>
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Data chart could not be rendered')
    expect(screen.getByRole('alert')).toHaveTextContent('invalid-schema')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('preserves ordinary fenced code blocks', () => {
    const { container } = render(
      <ReactMarkdown components={components}>{'```json\n{"ok":true}\n```'}</ReactMarkdown>
    )

    expect(container.querySelector('pre code.language-json')).not.toBeNull()
  })
})
