import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GraphCanvas } from './GraphCanvas'
import { SimpleEdge } from '../../edges/SimpleEdge'
import { SimpleNode } from '../../nodes/SimpleNode'
import { LARGE_GRAPH_NODE_THRESHOLD } from '../utils/graphPerformance'

import type { AppEdge, AppNode } from '../../types/reactflow'

const reactFlowSpy = vi.fn()
const controlsSpy = vi.fn()

vi.mock('@xyflow/react', () => ({
  ReactFlow: (props: any) => {
    reactFlowSpy(props)
    return <div data-testid="react-flow">{props.children}</div>
  },
  Background: () => <div data-testid="background" />,
  BackgroundVariant: {
    Dots: 'dots',
    Lines: 'lines',
    Cross: 'cross',
  },
  Controls: (props: any) => {
    controlsSpy(props)
    return <div data-testid="controls" />
  },
  MiniMap: () => <div data-testid="minimap" />,
  MarkerType: { ArrowClosed: 'ArrowClosed' },
  Position: { Top: 'top', Right: 'right', Bottom: 'bottom', Left: 'left' },
}))

describe('GraphCanvas browser zoom behavior', () => {
  const baseProps = {
    nodes: [],
    edges: [],
    onNodesChange: vi.fn(),
    onEdgesChange: vi.fn(),
    onNodeDragStart: vi.fn(),
    onNodeDrag: vi.fn(),
    onNodeDragStop: vi.fn(),
    onNodeClick: vi.fn(),
    showMinimap: false,
    background: 'dots',
    preventBrowserZoom: true,
  }

  beforeEach(() => {
    reactFlowSpy.mockClear()
    controlsSpy.mockClear()
  })

  const createNodes = (count: number): AppNode[] =>
    Array.from({ length: count }, (_, index) => ({
      id: `node-${index}`,
      type: 'box',
      position: { x: index * 20, y: 0 },
      data: { label: `Node ${index}`, kind: 'box' },
    }))

  const createEdge = (): AppEdge => ({
    id: 'edge-1',
    source: 'node-0',
    target: 'node-1',
    type: 'smart',
    animated: true,
  })

  it('keeps in-canvas zoom interactions enabled when browser zoom guard is on', () => {
    render(<GraphCanvas {...baseProps} preventBrowserZoom={true} />)

    const props = reactFlowSpy.mock.calls.at(-1)?.[0]
    expect(props.maxZoom).toBe(4)
    expect(props.zoomOnScroll).toBe(true)
    expect(props.zoomOnPinch).toBe(true)
    expect(props.zoomOnDoubleClick).toBe(true)
    expect(props.preventScrolling).toBe(true)
  })

  it('disables canvas zoom/pinch capture when browser zoom guard is off', () => {
    render(<GraphCanvas {...baseProps} preventBrowserZoom={false} />)

    const props = reactFlowSpy.mock.calls.at(-1)?.[0]
    expect(props.maxZoom).toBe(1)
    expect(props.zoomOnScroll).toBe(false)
    expect(props.zoomOnPinch).toBe(false)
    expect(props.zoomOnDoubleClick).toBe(false)
    expect(props.preventScrolling).toBe(false)
  })

  it('removes graph mutations and the interactivity toggle in read-only mode', () => {
    render(<GraphCanvas {...baseProps} readOnly={true} />)

    const props = reactFlowSpy.mock.calls.at(-1)?.[0]
    expect(props.nodesDraggable).toBe(false)
    expect(props.nodesConnectable).toBe(false)
    expect(props.edgesReconnectable).toBe(false)
    expect(props.deleteKeyCode).toBeNull()
    expect(controlsSpy.mock.calls.at(-1)?.[0].showInteractive).toBe(false)
  })

  it('keeps the full renderers for ordinary diagrams', () => {
    render(<GraphCanvas {...baseProps} nodes={createNodes(2)} edges={[createEdge()]} />)

    const props = reactFlowSpy.mock.calls.at(-1)?.[0]
    expect(props.nodeTypes.box).not.toBe(SimpleNode)
    expect(props.edgeTypes.smart).not.toBe(SimpleEdge)
    expect(props.edges[0].animated).toBe(true)
    expect(props.defaultEdgeOptions.animated).toBe(true)
    expect(props['data-render-mode']).toBe('full')
  })

  it('uses compact, non-animated renderers for large diagrams', () => {
    render(
      <GraphCanvas
        {...baseProps}
        nodes={createNodes(LARGE_GRAPH_NODE_THRESHOLD)}
        edges={[createEdge()]}
      />
    )

    const props = reactFlowSpy.mock.calls.at(-1)?.[0]
    expect(props.nodeTypes.box).toBe(SimpleNode)
    expect(props.edgeTypes.smart).toBe(SimpleEdge)
    expect(props.edges[0].animated).toBe(false)
    expect(props.defaultEdgeOptions.animated).toBe(false)
    expect(props.onlyRenderVisibleElements).toBe(true)
    expect(props['data-node-count']).toBe(LARGE_GRAPH_NODE_THRESHOLD)
    expect(props['data-render-mode']).toBe('compact')
  })
})
