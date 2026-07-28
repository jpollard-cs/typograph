import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildTimestampedFilename,
  copyPngBlobToClipboard,
  copyTextToClipboard,
  downloadBlob,
  rasterizeCanvasToPngBlob,
  rasterizeElementToPng,
  rasterizeSvgMarkupToPng,
  resolveExportCaptureDimensions,
  resolveExportScale,
  supportsPngClipboardWrite,
} from '../exportMedia'

describe('exportMedia helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('clamps export scale between 2× and 3×', () => {
    expect(resolveExportScale(1)).toBe(2)
    expect(resolveExportScale(2)).toBe(2)
    expect(resolveExportScale(2.4)).toBe(2)
    expect(resolveExportScale(2.6)).toBe(3)
    expect(resolveExportScale(8)).toBe(3)
  })

  it('builds timestamped mermaid and chart filenames', () => {
    const at = new Date(2026, 6, 28, 13, 5, 9)
    expect(buildTimestampedFilename('mermaid', at)).toBe('mermaid-20260728-130509.png')
    expect(buildTimestampedFilename('chart', at)).toBe('chart-20260728-130509.png')
  })

  it('downloads a blob through a temporary object URL', () => {
    const click = vi.fn()
    const remove = vi.fn()
    const anchor = {
      href: '',
      download: '',
      rel: '',
      click,
      remove,
    } as unknown as HTMLAnchorElement
    const createElement = vi.spyOn(document, 'createElement').mockReturnValue(anchor)
    const appendChild = vi.spyOn(document.body, 'appendChild').mockImplementation((node) => node)
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:export-test'),
      revokeObjectURL: vi.fn(),
    })

    downloadBlob(new Blob(['png'], { type: 'image/png' }), 'mermaid-test.png')

    expect(createElement).toHaveBeenCalledWith('a')
    expect(anchor.download).toBe('mermaid-test.png')
    expect(anchor.href).toBe('blob:export-test')
    expect(appendChild).toHaveBeenCalledWith(anchor)
    expect(click).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledTimes(1)
  })

  it('copies text with clipboard.writeText when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(copyTextToClipboard('# Hello')).resolves.toEqual({ ok: true })
    expect(writeText).toHaveBeenCalledWith('# Hello')
  })

  it('reports clipboard permission failures for text', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')),
      },
    })

    await expect(copyTextToClipboard('secret')).resolves.toMatchObject({
      ok: false,
      reason: 'denied',
      message: 'Clipboard permission denied.',
    })
  })

  it('reports secure-context clipboard failures distinctly', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi
          .fn()
          .mockRejectedValue(new Error('Clipboard is only available in a secure context')),
      },
    })

    await expect(copyTextToClipboard('secret')).resolves.toMatchObject({
      ok: false,
      reason: 'denied',
      message: 'Clipboard requires a secure context (HTTPS or localhost).',
    })
  })

  it('classifies non-permission clipboard failures as failed', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error('Clipboard unavailable')),
      },
    })

    await expect(copyTextToClipboard('secret')).resolves.toMatchObject({
      ok: false,
      reason: 'failed',
    })
  })

  it('detects PNG clipboard support and falls back when missing', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {},
    })
    expect(supportsPngClipboardWrite()).toBe(false)
    await expect(
      copyPngBlobToClipboard(new Blob(['x'], { type: 'image/png' }))
    ).resolves.toMatchObject({
      ok: false,
      reason: 'unsupported',
    })
  })

  it('copies PNG blobs through ClipboardItem when supported', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    class FakeClipboardItem {
      constructor(public readonly items: Record<string, Blob>) {}
    }
    vi.stubGlobal('ClipboardItem', FakeClipboardItem)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write },
    })

    const blob = new Blob(['png'], { type: 'image/png' })
    await expect(copyPngBlobToClipboard(blob)).resolves.toEqual({ ok: true })
    expect(write).toHaveBeenCalledTimes(1)
    const items = write.mock.calls[0]?.[0] as FakeClipboardItem[]
    expect(items[0]).toBeInstanceOf(FakeClipboardItem)
    expect(items[0].items['image/png']).toBe(blob)
  })

  it('rasterizes SVG markup onto a scaled canvas', async () => {
    const drawImage = vi.fn()
    const fillRect = vi.fn()
    const scale = vi.fn()
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        fillRect,
        scale,
        drawImage,
      }),
      toBlob: (callback: (blob: Blob | null) => void) => {
        callback(new Blob(['png'], { type: 'image/png' }))
      },
    }
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'canvas') return fakeCanvas as unknown as HTMLCanvasElement
      return document.createElementNS('http://www.w3.org/1999/xhtml', tag)
    })

    class FakeImage {
      decoding = 'async'
      src = ''
      addEventListener(type: string, listener: () => void) {
        if (type === 'load') listener()
      }
    }
    vi.stubGlobal('Image', FakeImage)

    const blob = await rasterizeSvgMarkupToPng({
      svgMarkup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"></svg>',
      scale: 2,
      padding: 10,
      background: '#ffffff',
    })

    expect(blob.type).toBe('image/png')
    expect(fakeCanvas.width).toBe(240) // (100 + 20) * 2
    expect(fakeCanvas.height).toBe(140) // (50 + 20) * 2
    expect(scale).toHaveBeenCalledWith(2, 2)
    expect(fillRect).toHaveBeenCalled()
    expect(drawImage).toHaveBeenCalled()
  })

  it('rasterizes a canvas element at the requested CSS scale', async () => {
    const drawImage = vi.fn()
    const source = {
      width: 100,
      height: 50,
      clientWidth: 100,
      clientHeight: 50,
    } as HTMLCanvasElement

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        fillRect: vi.fn(),
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        drawImage,
      }),
      toBlob: (callback: (blob: Blob | null) => void) => {
        callback(new Blob(['png'], { type: 'image/png' }))
      },
    }
    vi.spyOn(document, 'createElement').mockReturnValue(fakeCanvas as unknown as HTMLCanvasElement)

    const blob = await rasterizeCanvasToPngBlob(source, { scale: 3, background: '#fff' })
    expect(blob.type).toBe('image/png')
    expect(fakeCanvas.width).toBe(300)
    expect(fakeCanvas.height).toBe(150)
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0, 300, 150)
  })

  it('measures PNG bounds from the filtered clone, not the live source height', () => {
    const root = document.createElement('figure')
    Object.defineProperty(root, 'clientWidth', { configurable: true, value: 400 })
    Object.defineProperty(root, 'scrollWidth', { configurable: true, value: 400 })
    Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 500 })

    const chart = document.createElement('div')
    chart.className = 'data-chart-canvas-frame'
    root.appendChild(chart)

    const table = document.createElement('details')
    table.className = 'data-chart-table-details'
    table.open = true
    root.appendChild(table)

    const appendChild = vi.spyOn(document.body, 'appendChild').mockImplementation(function (
      this: HTMLElement,
      node
    ) {
      const sandbox = node as HTMLElement
      const clone = sandbox.firstElementChild
      if (clone instanceof HTMLElement) {
        Object.defineProperty(clone, 'scrollWidth', { configurable: true, value: 400 })
        Object.defineProperty(clone, 'clientWidth', { configurable: true, value: 400 })
        Object.defineProperty(clone, 'scrollHeight', { configurable: true, value: 140 })
        Object.defineProperty(clone, 'clientHeight', { configurable: true, value: 140 })
      }
      return HTMLElement.prototype.appendChild.call(this, node)
    })

    const dimensions = resolveExportCaptureDimensions(
      root,
      (node) => !(node instanceof Element && node.classList.contains('data-chart-table-details'))
    )

    expect(dimensions).toEqual({ width: 400, height: 140 })
    appendChild.mockRestore()
  })

  it('rasterizes a DOM element and replaces canvases with bitmap snapshots', async () => {
    const root = document.createElement('div')
    root.style.width = '120px'
    Object.defineProperty(root, 'scrollWidth', { configurable: true, value: 120 })
    Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 80 })
    Object.defineProperty(root, 'clientWidth', { configurable: true, value: 120 })
    Object.defineProperty(root, 'clientHeight', { configurable: true, value: 80 })

    const appendChild = vi.spyOn(document.body, 'appendChild').mockImplementation(function (
      this: HTMLElement,
      node
    ) {
      const sandbox = node as HTMLElement
      const clone = sandbox.firstElementChild
      if (clone instanceof HTMLElement) {
        Object.defineProperty(clone, 'scrollWidth', { configurable: true, value: 120 })
        Object.defineProperty(clone, 'clientWidth', { configurable: true, value: 120 })
        Object.defineProperty(clone, 'scrollHeight', { configurable: true, value: 80 })
        Object.defineProperty(clone, 'clientHeight', { configurable: true, value: 80 })
      }
      return HTMLElement.prototype.appendChild.call(this, node)
    })

    const canvas = document.createElement('canvas')
    canvas.width = 40
    canvas.height = 20
    Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: 40 })
    Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: 20 })
    const toDataURL = vi.fn(() => 'data:image/png;base64,AAAA')
    canvas.toDataURL = toDataURL
    root.appendChild(canvas)

    const ignored = document.createElement('button')
    ignored.setAttribute('data-export-ignore', '')
    ignored.textContent = 'Download PNG'
    root.appendChild(ignored)

    const drawImage = vi.fn()
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        fillRect: vi.fn(),
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        scale: vi.fn(),
        drawImage,
      }),
      toBlob: (callback: (blob: Blob | null) => void) => {
        callback(new Blob(['png'], { type: 'image/png' }))
      },
    }
    const createElement = vi.spyOn(document, 'createElement')
    createElement.mockImplementation((tag) => {
      if (tag === 'canvas') return fakeCanvas as unknown as HTMLCanvasElement
      return document.createElementNS('http://www.w3.org/1999/xhtml', tag)
    })

    class FakeImage {
      decoding = 'async'
      src = ''
      addEventListener(type: string, listener: () => void) {
        if (type === 'load') listener()
      }
    }
    vi.stubGlobal('Image', FakeImage)

    const blob = await rasterizeElementToPng(root, {
      scale: 2,
      background: '#ffffff',
      filter: (node) => !(node instanceof Element && node.hasAttribute('data-export-ignore')),
    })

    expect(blob.type).toBe('image/png')
    expect(toDataURL).toHaveBeenCalled()
    expect(fakeCanvas.width).toBe(240)
    expect(fakeCanvas.height).toBe(160)
    expect(drawImage).toHaveBeenCalled()
    appendChild.mockRestore()
  })
})
