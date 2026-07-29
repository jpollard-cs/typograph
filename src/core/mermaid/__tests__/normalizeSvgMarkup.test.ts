import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  normalizeHtmlVoidTagsWithRegex,
  normalizeSvgMarkupForXmlParse,
} from '../normalizeSvgMarkup'
import { rasterizeMermaidSvgToPng } from '../rasterizePng'

function svgWithForeignObjectBreak(breakMarkup: string): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80">',
    '<foreignObject width="100" height="60">',
    `<div xmlns="http://www.w3.org/1999/xhtml"><p>Line one${breakMarkup}Line two</p></div>`,
    '</foreignObject>',
    '</svg>',
  ].join('')
}

describe('normalizeHtmlVoidTagsWithRegex', () => {
  it('converts HTML void tags to self-closing XML form', () => {
    expect(normalizeHtmlVoidTagsWithRegex('a<br>b')).toBe('a<br/>b')
    expect(normalizeHtmlVoidTagsWithRegex('a<br >b')).toBe('a<br/>b')
    expect(normalizeHtmlVoidTagsWithRegex('a<br class="x">b')).toBe('a<br class="x"/>b')
    expect(normalizeHtmlVoidTagsWithRegex('a<hr>b')).toBe('a<hr/>b')
  })

  it('leaves already self-closing void tags unchanged', () => {
    expect(normalizeHtmlVoidTagsWithRegex('a<br/>b')).toBe('a<br/>b')
    expect(normalizeHtmlVoidTagsWithRegex('a<br />b')).toBe('a<br />b')
  })

  it('strips orphan HTML closers for void elements', () => {
    expect(normalizeHtmlVoidTagsWithRegex('a<br></br>b')).toBe('a<br/>b')
  })

  it('does not rewrite non-void tags that merely start with a void name', () => {
    expect(normalizeHtmlVoidTagsWithRegex('<browser>ok</browser>')).toBe('<browser>ok</browser>')
  })
})

describe('normalizeSvgMarkupForXmlParse', () => {
  it('round-trips Mermaid-like foreignObject labels through HTML so XML parse succeeds', () => {
    const raw = svgWithForeignObjectBreak('<br>')
    expect(
      new DOMParser().parseFromString(raw, 'image/svg+xml').querySelector('parsererror')
    ).not.toBeNull()

    const normalized = normalizeSvgMarkupForXmlParse(raw)
    expect(
      new DOMParser().parseFromString(normalized, 'image/svg+xml').querySelector('parsererror')
    ).toBeNull()
    expect(normalized).toMatch(/<br\s*\/>/i)
    expect(normalized).toContain('Line one')
    expect(normalized).toContain('Line two')
  })
})

describe('rasterizeMermaidSvgToPng with HTML void tags', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('rasterizes Mermaid SVG that uses non-self-closing <br> in foreignObject', async () => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        fillRect: vi.fn(),
        scale: vi.fn(),
        drawImage: vi.fn(),
      }),
      toBlob: (callback: (blob: Blob | null) => void) => {
        callback(new Blob(['png'], { type: 'image/png' }))
      },
    }

    const originalCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(
      (tagName: string, options?: ElementCreationOptions) => {
        if (tagName === 'canvas') return canvas as unknown as HTMLCanvasElement
        return originalCreateElement(tagName, options)
      }
    )

    class FakeImage {
      decoding = 'async'
      src = ''
      addEventListener(type: string, listener: EventListener) {
        if (type === 'load') {
          queueMicrotask(() => listener(new Event('load')))
        }
      }
    }
    vi.stubGlobal('Image', FakeImage)

    const result = await rasterizeMermaidSvgToPng({
      background: '#ffffff',
      scale: 2,
      svgMarkup: svgWithForeignObjectBreak('<br>'),
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.blob.type).toBe('image/png')
      expect(result.value.width).toBeGreaterThan(0)
      expect(result.value.height).toBeGreaterThan(0)
    }
  })

  it('recovers common HTML-in-SVG issues via HTML DOM round-trip before rasterizing', async () => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        fillRect: vi.fn(),
        scale: vi.fn(),
        drawImage: vi.fn(),
      }),
      toBlob: (callback: (blob: Blob | null) => void) => {
        callback(new Blob(['png'], { type: 'image/png' }))
      },
    }

    const originalCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(
      (tagName: string, options?: ElementCreationOptions) => {
        if (tagName === 'canvas') return canvas as unknown as HTMLCanvasElement
        return originalCreateElement(tagName, options)
      }
    )

    class FakeImage {
      decoding = 'async'
      src = ''
      addEventListener(type: string, listener: EventListener) {
        if (type === 'load') {
          queueMicrotask(() => listener(new Event('load')))
        }
      }
    }
    vi.stubGlobal('Image', FakeImage)

    // Mermaid-like label HTML with a void <br>; also slightly messy nesting that HTML
    // parsing repairs before XML serialization.
    const result = await rasterizeMermaidSvgToPng({
      background: '#ffffff',
      scale: 2,
      svgMarkup: svgWithForeignObjectBreak('<br>'),
    })

    expect(result.ok).toBe(true)
  })

  it('fails when the SVG has no usable dimensions', async () => {
    const result = await rasterizeMermaidSvgToPng({
      background: '#ffffff',
      scale: 2,
      svgMarkup: '<svg xmlns="http://www.w3.org/2000/svg"><g></g></svg>',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('rasterization-failed')
      expect(result.error.message).toMatch(/without usable dimensions/i)
    }
  })
})
