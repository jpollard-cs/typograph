import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { GraphCanvas } from './GraphCanvas'

const reactFlowSpy = vi.fn()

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
  Controls: () => <div data-testid="controls" />,
  MiniMap: () => <div data-testid="minimap" />,
  MarkerType: { ArrowClosed: 'ArrowClosed' },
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
})
