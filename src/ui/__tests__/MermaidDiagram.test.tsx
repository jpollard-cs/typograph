import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import mermaid from 'mermaid'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetMermaidLayoutCacheForTests, MermaidDiagram } from '../MermaidDiagram'

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    registerLayoutLoaders: vi.fn(),
    parse: vi.fn(),
    render: vi.fn(),
  },
}))

vi.mock('@mermaid-js/layout-elk', () => ({
  default: [{ name: 'elk-layout-loader-mock' }],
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
    __resetMermaidLayoutCacheForTests()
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

  it('defaults flowcharts to ELK renderer when no layout override is provided', async () => {
    await renderDiagram()

    const parseInput = mockedMermaid.parse.mock.calls.at(-1)?.[0]
    const renderInput = mockedMermaid.render.mock.calls.at(-1)?.[1]
    expect(typeof parseInput).toBe('string')
    expect(parseInput as string).not.toContain('%%{init:')
    expect(renderInput as string).toContain('"flowchart":{"defaultRenderer":"elk"}')
    expect(mockedMermaid.registerLayoutLoaders).toHaveBeenCalled()
  })

  it('does not inject ELK defaults when a flowchart layout is explicitly configured', async () => {
    render(
      <MermaidDiagram
        code={`---
config:
  layout: custom-layout
---
flowchart TD
A --> B`}
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const parseInput = mockedMermaid.parse.mock.calls.at(-1)?.[0]
    expect(typeof parseInput).toBe('string')
    expect(parseInput as string).not.toContain('"flowchart":{"defaultRenderer":"elk"}')
    expect(mockedMermaid.registerLayoutLoaders).not.toHaveBeenCalled()
  })

  it('does not inject flowchart renderer defaults for non-flowchart diagrams', async () => {
    render(
      <MermaidDiagram
        code={`sequenceDiagram
Alice->>Bob: hello`}
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const parseInput = mockedMermaid.parse.mock.calls.at(-1)?.[0]
    expect(typeof parseInput).toBe('string')
    expect(parseInput as string).not.toContain('"flowchart":{"defaultRenderer":"elk"}')
  })

  it('supports wheel zoom in the viewport', async () => {
    const { container } = await renderDiagram()
    await unlockZoomControls()

    const zoomIn = screen.getByLabelText('Zoom in mermaid diagram')
    fireEvent.click(zoomIn)

    const viewport = container.querySelector('.mermaid-viewport') as HTMLDivElement
    const canvas = container.querySelector('.mermaid-canvas-transform') as HTMLDivElement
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
    })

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

  it('resets pan and zoom transform when locking controls again', async () => {
    const { container } = await renderDiagram()
    await unlockZoomControls()

    const viewport = container.querySelector('.mermaid-viewport') as HTMLDivElement
    const canvas = container.querySelector('.mermaid-canvas-transform') as HTMLDivElement
    expect(viewport).toBeTruthy()
    expect(canvas).toBeTruthy()

    fireEvent.click(screen.getByLabelText('Zoom in mermaid diagram'))
    fireEvent.click(screen.getByLabelText('Zoom in mermaid diagram'))
    expect(canvas.style.transform).toContain('scale(1.5)')

    fireEvent.pointerDown(viewport, { button: 0, pointerId: 1, clientX: 140, clientY: 120 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 190, clientY: 160 })
    fireEvent.pointerUp(viewport, { pointerId: 1, clientX: 190, clientY: 160 })
    expect(canvas.style.transform).not.toBe('translate(0px, 0px) scale(1)')

    fireEvent.click(screen.getByLabelText('Lock mermaid zoom controls'))

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })
    expect(screen.queryByLabelText('Zoom in mermaid diagram')).not.toBeInTheDocument()
    expect(canvas.style.transform).toBe('translate(0px, 0px) scale(1)')
  })

  it('exposes download and copy PNG actions once rendered', async () => {
    await renderDiagram()

    expect(
      screen.getByRole('button', { name: 'Download mermaid diagram as PNG' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Copy mermaid diagram PNG to clipboard' })
    ).toBeInTheDocument()
  })

  it('opens and closes fullscreen mermaid preview', async () => {
    await renderDiagram()

    fireEvent.click(screen.getByLabelText('Open mermaid fullscreen preview'))

    await waitFor(() => {
      const dialog = screen.getByRole('dialog', { name: 'Mermaid fullscreen preview' })
      expect(dialog).toBeInTheDocument()
      expect(dialog.querySelector('.modal-content.maximized')).not.toBeNull()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Mermaid fullscreen preview' })
      ).not.toBeInTheDocument()
    })
  })

  it('improves label contrast for light custom node fills in dark mode', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 220 120" xmlns="http://www.w3.org/2000/svg">
          <g class="node">
            <rect fill="#f8fafc" x="10" y="10" width="200" height="70" />
            <g class="label">
              <text fill="#f8fafc" x="30" y="50">Low contrast</text>
            </g>
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const textNode = container.querySelector('.mermaid-canvas svg g.node text')
    expect(textNode).toBeTruthy()
    expect(textNode?.getAttribute('fill')).toBe('#111827')

    fireEvent.click(screen.getByLabelText('Unlock mermaid zoom controls'))
    await waitFor(() => {
      expect(screen.getByLabelText('Lock mermaid zoom controls')).toBeInTheDocument()
    })
    expect(textNode?.getAttribute('fill')).toBe('#111827')
  })

  it('improves label contrast for hand-drawn rough nodes in dark mode', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 260 140" xmlns="http://www.w3.org/2000/svg">
          <g class="rough-node default">
            <rect x="20" y="20" width="220" height="90" fill="#f8fafc" stroke="#94a3b8" />
            <g class="label">
              <text fill="#f8fafc" x="30" y="70">TaskGroupExecutorService</text>
            </g>
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const nodeLabel = container.querySelector('.mermaid-canvas svg g.rough-node text')
    expect(nodeLabel).toBeTruthy()
    expect(nodeLabel?.getAttribute('fill')).toBe('#111827')

    fireEvent.click(screen.getByLabelText('Unlock mermaid zoom controls'))
    await waitFor(() => {
      expect(screen.getByLabelText('Lock mermaid zoom controls')).toBeInTheDocument()
    })
    expect(nodeLabel?.getAttribute('fill')).toBe('#111827')
  })

  it('normalizes mermaid inline sizing so small diagrams can use full viewport space', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg
          viewBox="0 0 170 260"
          width="100%"
          style="max-width: 170px;"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g class="node">
            <rect x="40" y="30" width="90" height="56" />
            <rect x="40" y="160" width="90" height="56" />
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = await renderDiagram()
    const svgNode = container.querySelector('.mermaid-canvas svg')
    expect(svgNode).toBeTruthy()
    const style = svgNode?.getAttribute('style') || ''
    expect(style).toContain('max-width: 100%')
    expect(style).toContain('width: 100%')
    expect(style).toContain('height: 100%')
  })

  it('preserves hand-drawn pattern fills while improving text contrast in dark mode', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 300 160" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="rough-fill" width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#d6e2f0" />
              <path d="M0 0L8 8" stroke="#0f172a" stroke-width="2" />
            </pattern>
          </defs>
          <g class="node">
            <rect fill="url(#rough-fill)" x="20" y="20" width="120" height="70" />
            <text fill="#d6e2f0" x="45" y="60">A</text>
          </g>
          <g class="edgePath">
            <path d="M140 55 L260 55" stroke="#1f2937" stroke-width="1" />
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const nodeRect = container.querySelector('.mermaid-canvas svg g.node rect')
    expect(nodeRect?.getAttribute('fill')).toBe('url(#rough-fill)')

    const textNode = container.querySelector('.mermaid-canvas svg g.node text')
    expect(textNode?.getAttribute('fill')).toBe('#111827')
  })

  it('resolves quoted pattern fills for contrast decisions without rewriting source fill', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 240 140" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="rough-quoted" width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" style="fill: #d6e2f0" />
              <path d="M0 0L8 8" stroke="#0f172a" stroke-width="2" />
            </pattern>
          </defs>
          <g class="node">
            <rect style="fill: url('#rough-quoted')" x="20" y="20" width="120" height="70" />
            <text fill="#f8fafc" x="45" y="60">Quoted</text>
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const nodeRect = container.querySelector('.mermaid-canvas svg g.node rect')
    const style = nodeRect?.getAttribute('style') || ''
    expect(style).toContain("fill: url('#rough-quoted')")
    const nodeLabel = container.querySelector('.mermaid-canvas svg g.node text')
    expect(nodeLabel?.getAttribute('fill')).toBeTruthy()
  })

  it('preserves handDrawn config in dark mode before parsing', async () => {
    mockedMermaid.parse.mockResolvedValueOnce({
      diagramType: 'flowchart-v2',
      config: {},
    })
    mockedMermaid.render.mockResolvedValueOnce({
      svg: '<svg viewBox="0 0 120 60"><text x="8" y="18">A</text></svg>',
      diagramType: 'flowchart-v2',
    })

    render(
      <MermaidDiagram
        code={`%%{init: { 'look': 'handDrawn' }}%%
flowchart TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const parseCall = mockedMermaid.parse.mock.calls.at(-1)?.[0] as string
    expect(parseCall.toLowerCase()).toContain('handdrawn')
    expect(parseCall).not.toContain("look': 'classic'")
  })

  it('does not prepend graph TD ahead of mermaid frontmatter config', async () => {
    mockedMermaid.parse.mockResolvedValueOnce({
      diagramType: 'flowchart-v2',
      config: {},
    })
    mockedMermaid.render.mockResolvedValueOnce({
      svg: '<svg viewBox="0 0 120 60"><text x="8" y="18">A</text></svg>',
      diagramType: 'flowchart-v2',
    })

    render(
      <MermaidDiagram
        code={`---
config:
  layout: dagre
  look: handDrawn
---
flowchart TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const parseCall = mockedMermaid.parse.mock.calls.at(-1)?.[0] as string
    const renderCall = mockedMermaid.render.mock.calls.at(-1)?.[1] as string
    expect(parseCall.startsWith('graph TD\n---')).toBe(false)
    expect(parseCall.trimStart().startsWith('---')).toBe(true)
    expect(parseCall).toContain('layout: dagre')
    expect(parseCall).not.toContain('%%{init:')
    expect(renderCall).toContain('%%{init:')
  })

  it('falls back elk layout config to dagre when elk loader is unavailable', async () => {
    mockedMermaid.parse.mockResolvedValueOnce({
      diagramType: 'flowchart-v2',
      config: {},
    })
    mockedMermaid.render.mockResolvedValueOnce({
      svg: '<svg viewBox="0 0 120 60"><text x="8" y="18">A</text></svg>',
      diagramType: 'flowchart-v2',
    })
    mockedMermaid.registerLayoutLoaders.mockImplementationOnce(() => {
      throw new Error('elk loader unavailable')
    })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    render(
      <MermaidDiagram
        code={`---
config:
  layout: elk
---
flowchart TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const parseCall = mockedMermaid.parse.mock.calls.at(-1)?.[0] as string
    const renderCall = mockedMermaid.render.mock.calls.at(-1)?.[1] as string
    expect(parseCall).toContain('layout: elk')
    expect(renderCall).toContain('layout: dagre')
    expect(renderCall).not.toContain('layout: elk')
    expect(warnSpy).toHaveBeenCalled()
    warnSpy.mockRestore()
  })

  it('forces a transparent SVG canvas background in dark mode', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 120 60" style="max-width: 120px; background-color: #ffffff;" xmlns="http://www.w3.org/2000/svg">
          <g class="node">
            <rect x="10" y="10" width="50" height="25" fill="#e5e7eb" />
            <text x="20" y="28" fill="#f8fafc">A</text>
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const svgNode = container.querySelector('.mermaid-canvas svg')
    const style = svgNode?.getAttribute('style') || ''
    expect(style).toContain('background-color: transparent')
  })

  it('increases low-contrast edge strokes in dark mode', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 260 120" xmlns="http://www.w3.org/2000/svg">
          <g class="edgePath">
            <path d="M20 60 L220 60" stroke="#2f343a" style="stroke-width:0.6; stroke-opacity:0.35;" />
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const edgePath = container.querySelector('.mermaid-canvas svg g.edgePath path')
    expect(edgePath).toBeTruthy()
    const style = edgePath?.getAttribute('style') || ''
    expect(style).toContain('stroke-width')
    expect(style).toContain('stroke-opacity: 0.95')
  })

  it('stabilizes edge label contrast in dark mode', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 320 160" xmlns="http://www.w3.org/2000/svg">
          <g class="edgeLabel">
            <rect x="100" y="30" width="130" height="34" fill="#f8fafc" stroke="#d1d5db" />
            <g class="label">
              <text x="112" y="52" fill="#f8fafc">distill/curate context</text>
            </g>
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const edgeLabelRect = container.querySelector('.mermaid-canvas svg g.edgeLabel rect')
    expect(edgeLabelRect?.getAttribute('fill')).toBe('#111827')
    const rectStyle = edgeLabelRect?.getAttribute('style') || ''
    expect(rectStyle).toContain('fill: #111827 !important')
    expect(rectStyle).toContain('stroke: #64748b !important')

    const edgeLabelText = container.querySelector('.mermaid-canvas svg g.edgeLabel text')
    expect(edgeLabelText?.getAttribute('fill')).toBe('#f8fafc')
    const textStyle = edgeLabelText?.getAttribute('style') || ''
    expect(textStyle).toContain('fill: #f8fafc !important')
  })

  it('softens very light cluster fills in dark mode to avoid washed-out subgraphs', async () => {
    mockedMermaid.render.mockResolvedValueOnce({
      svg: `
        <svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg">
          <g class="cluster">
            <rect x="20" y="20" width="280" height="130" fill="#fbf9f6" stroke="#cbd5e1" />
            <text x="30" y="46" fill="#f8fafc">application</text>
          </g>
        </svg>
      `,
      diagramType: 'flowchart-v2',
    })

    const { container } = render(
      <MermaidDiagram
        code={`graph TD
A --> B`}
        darkMode
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Unlock mermaid zoom controls')).toBeInTheDocument()
    })

    const clusterRect = container.querySelector('.mermaid-canvas svg g.cluster rect')
    const style = clusterRect?.getAttribute('style') || ''
    expect(style).toContain('fill: #0f172a')
    expect(style).toContain('fill-opacity: 0.82')
  })
})
