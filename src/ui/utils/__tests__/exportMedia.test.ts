import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildTimestampedFilename,
  copyPngBlobToClipboard,
  copyTextToClipboard,
  downloadBlob,
  rasterizeCanvasToPngBlob,
  rasterizeSvgMarkupToPng,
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
})
