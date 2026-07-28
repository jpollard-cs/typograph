import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { createDocument, parseCanonicalDocument } from '../../../core/document'
import { PortableViewer } from '../PortableViewer'

vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: React.ReactNode }) => children,
  useEdgesState: (initial: unknown[]) => [initial, vi.fn(), vi.fn()],
  useNodesInitialized: () => true,
  useNodesState: (initial: unknown[]) => [initial, vi.fn(), vi.fn()],
  useReactFlow: () => ({ fitView: vi.fn(() => Promise.resolve(true)) }),
}))

vi.mock('../../shell/GraphCanvas', () => ({
  GraphCanvas: ({
    nodes,
    onNodeClick,
  }: {
    nodes: Array<{ id: string }>
    onNodeClick: (event: unknown, node: { id: string }) => void
  }) => (
    <button type="button" onClick={() => onNodeClick(null, nodes[0])}>
      Open first node
    </button>
  ),
}))

const chartHandle = vi.hoisted(() => ({
  clearFocus: vi.fn(),
  destroy: vi.fn(),
  exportPngBlob: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
  focusPoint: vi.fn(),
  refreshTheme: vi.fn(),
  setSeriesVisible: vi.fn(),
  withExportResolution: vi.fn(async (_scale: number, run: () => Promise<unknown>) => run()),
}))

vi.mock('../../markdown/visualizations/dataChart/chartJsAdapter', () => ({
  createDataChart: vi.fn(() => chartHandle),
}))

describe('PortableViewer', () => {
  it('opens rich node details and renders built-in visualizations from the ejected surface', async () => {
    const chart = {
      version: '1.0',
      type: 'bar',
      title: 'Deployments',
      description: 'Successful deployments by week.',
      axes: { x: { label: 'Week' }, y: { label: 'Deployments' } },
      labels: ['Week 1', 'Week 2'],
      series: [{ id: 'production', label: 'Production', values: [12, 18] }],
    }
    const document = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: {
        edges: [],
        nodes: [
          {
            id: 'deployment-node',
            type: 'box',
            label: 'Deployment node',
            position: { x: 0, y: 0 },
            data: {
              description: ['```typograph-chart', JSON.stringify(chart), '```'].join('\n'),
            },
          },
        ],
      },
    })

    render(
      <PortableViewer document={document} runtimeVersion="0.1.0" sourceJson={'{"test":true}'} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open first node' }))

    expect(screen.getByRole('heading', { name: 'Deployment node' })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /Deployments/ })).toBeInTheDocument()
  })
})
