import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import mermaid from 'mermaid'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MermaidDiagram } from '../MermaidDiagram'

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    parse: vi.fn(),
    render: vi.fn(),
  },
}))

const mockedMermaid = vi.mocked(mermaid, true)

async function renderDiagram() {
  const rendered = render(
    <MermaidDiagram
      code={`graph TD
A --> B`}
    />
  )

  await waitFor(() => {
    expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
  })

  return rendered
}

async function unlockZoomControls() {
  fireEvent.click(screen.getByLabelText('Unlock mermaid zoom controls'))
  await waitFor(() => {
    expect(screen.getByLabelText('Zoom in mermaid diagram')).toBeInTheDocument()
  })
}

describe('MermaidDiagram zoom controls', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedMermaid.parse.mockResolvedValue({
      diagramType: 'flowchart-v2',
      config: {},
    })
    mockedMermaid.render.mockResolvedValue({
      svg: '<svg viewBox="0 0 120 60"><text x="8" y="18">A</text></svg>',
      diagramType: 'flowchart-v2',
    })
  })

  it('zooms in and out in 25% steps', async () => {
    await renderDiagram()
    await unlockZoomControls()

    const zoomIn = screen.getByLabelText('Zoom in mermaid diagram')
    const zoomOut = screen.getByLabelText('Zoom out mermaid diagram')
    const zoomValue = screen.getByLabelText('Edit mermaid zoom percentage')
    expect(zoomValue).toHaveTextContent('100%')

    fireEvent.click(zoomIn)
    expect(zoomValue).toHaveTextContent('125%')

    fireEvent.click(zoomOut)
    expect(zoomValue).toHaveTextContent('100%')

    fireEvent.click(zoomIn)
    fireEvent.click(zoomIn)
    expect(zoomValue).toHaveTextContent('150%')
  })

  it('supports wheel zoom in the viewport', async () => {
    const { container } = await renderDiagram()
    await unlockZoomControls()

    const zoomIn = screen.getByLabelText('Zoom in mermaid diagram')
    fireEvent.click(zoomIn)

    const viewport = container.querySelector('.mermaid-viewport') as HTMLDivElement
    const canvas = container.querySelector('.mermaid-canvas') as HTMLDivElement
    expect(viewport).toBeTruthy()
    expect(canvas).toBeTruthy()

    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 400,
      bottom: 240,
      width: 400,
      height: 240,
      toJSON: () => ({}),
    } as DOMRect)

    fireEvent.wheel(viewport, { deltaY: -120, clientX: 200, clientY: 120 })
    expect(canvas.style.transform).toContain('scale(1.5)')
  })

  it('uses compact viewport height for very wide diagrams', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: '<svg viewBox="0 0 2000 220"><text x="8" y="18">Wide</text></svg>',
      diagramType: 'flowchart-v2',
    })

    const { container } = await renderDiagram()
    const viewport = container.querySelector('.mermaid-viewport') as HTMLDivElement
    expect(viewport).toBeTruthy()
    await waitFor(() => {
      expect(viewport.style.height).toMatch(/px$/)
    })
    const compactHeight = Number.parseFloat(viewport.style.height)
    expect(compactHeight).toBeGreaterThanOrEqual(120)
    expect(compactHeight).toBeLessThanOrEqual(320)
  })

  it('supports manual zoom entry', async () => {
    await renderDiagram()
    await unlockZoomControls()

    const zoomValue = screen.getByLabelText('Edit mermaid zoom percentage')
    fireEvent.click(zoomValue)

    const zoomInput = screen.getByLabelText('Mermaid zoom percentage')
    fireEvent.focus(zoomInput)
    fireEvent.change(zoomInput, { target: { value: '225' } })
    fireEvent.blur(zoomInput)
    expect(screen.getByLabelText('Edit mermaid zoom percentage')).toHaveTextContent('225%')

    fireEvent.click(screen.getByLabelText('Edit mermaid zoom percentage'))
    const invalidZoomInput = screen.getByLabelText('Mermaid zoom percentage')
    fireEvent.change(invalidZoomInput, { target: { value: 'foo' } })
    fireEvent.blur(invalidZoomInput)
    expect(screen.getByLabelText('Edit mermaid zoom percentage')).toHaveTextContent('225%')

    fireEvent.click(screen.getByLabelText('Edit mermaid zoom percentage'))
    const cancelledZoomInput = screen.getByLabelText('Mermaid zoom percentage')
    fireEvent.change(cancelledZoomInput, { target: { value: '350' } })
    fireEvent.keyDown(cancelledZoomInput, { key: 'Escape' })
    expect(screen.getByLabelText('Edit mermaid zoom percentage')).toHaveTextContent('225%')
  })

  it('locks zoom by default and re-locks after diagram content changes', async () => {
    const { rerender } = await renderDiagram()

    expect(screen.queryByLabelText('Zoom in mermaid diagram')).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Unlock mermaid zoom controls'))
    await waitFor(() => {
      expect(screen.getByLabelText('Lock mermaid zoom controls')).toBeInTheDocument()
    })
    expect(screen.getByLabelText('Zoom in mermaid diagram')).toBeInTheDocument()

    rerender(
      <MermaidDiagram
        code={`graph TD
A --> C`}
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })
    expect(screen.queryByLabelText('Zoom in mermaid diagram')).not.toBeInTheDocument()
  })

  it('opens and closes fullscreen mermaid preview', async () => {
    await renderDiagram()

    fireEvent.click(screen.getByLabelText('Open mermaid fullscreen preview'))

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Mermaid fullscreen preview' })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Mermaid fullscreen preview' })
      ).not.toBeInTheDocument()
    })
  })
})
