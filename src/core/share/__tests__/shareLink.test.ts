import { describe, expect, it } from 'vitest'

import {
  buildShareLink,
  readShareQueryParams,
  RemoteDocumentError,
  resolveShareSiteBase,
} from '../index'

describe('buildShareLink', () => {
  it('encodes the document URL in the query string', () => {
    const raw =
      'https://raw.githubusercontent.com/acme/docs/main/path with spaces/file.typograph.json?token=abc&x=1'
    const link = buildShareLink({
      siteOrigin: 'https://typograph.dev',
      documentUrl: raw,
    })

    const parsed = new URL(link)
    expect(parsed.origin).toBe('https://typograph.dev')
    expect(parsed.pathname).toBe('/')
    expect(parsed.searchParams.get('url')).toBe(new URL(raw).toString())
    // Inner query separators must be encoded in the outer query string.
    expect(link).toContain(encodeURIComponent(new URL(raw).toString()))
    expect(parsed.searchParams.get('url')).toContain('token=abc')
    expect(parsed.searchParams.has('x')).toBe(false)
  })

  it('includes optional integrity', () => {
    const link = buildShareLink({
      siteOrigin: 'https://typograph.dev/',
      documentUrl: 'https://gist.githubusercontent.com/u/id/raw/doc.typograph.json',
      integrity: 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    })
    const parsed = new URL(link)
    expect(parsed.searchParams.get('integrity')).toBe(
      'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
    )
  })

  it('includes focus, theme, cvd, and embed params', () => {
    const link = buildShareLink({
      siteOrigin: 'https://typograph.dev',
      documentUrl: 'https://raw.githubusercontent.com/o/r/main/a.typograph.json',
      node: 'node_architecture',
      block: 'mermaid:0',
      theme: 'dark',
      cvd: 'red-green',
      embed: true,
    })
    const parsed = new URL(link)
    expect(parsed.searchParams.get('node')).toBe('node_architecture')
    expect(parsed.searchParams.get('block')).toBe('mermaid:0')
    expect(parsed.searchParams.get('theme')).toBe('dark')
    expect(parsed.searchParams.get('cvd')).toBe('red-green')
    expect(parsed.searchParams.get('embed')).toBe('1')
  })

  it('rejects invalid block selectors', () => {
    expect(() =>
      buildShareLink({
        siteOrigin: 'https://typograph.dev',
        documentUrl: 'https://raw.githubusercontent.com/o/r/main/a.typograph.json',
        block: 'python:0',
      })
    ).toThrow(/Invalid block selector/)
  })

  it('rejects non-allowlisted document URLs', () => {
    expect(() =>
      buildShareLink({
        siteOrigin: 'https://typograph.dev',
        documentUrl: 'https://evil.example/doc.json',
      })
    ).toThrow(RemoteDocumentError)
  })

  it('preserves subpath from site origin for GitHub Pages-style deploys', () => {
    const link = buildShareLink({
      siteOrigin: 'https://jpollard-cs.github.io/typograph/',
      documentUrl: 'https://raw.githubusercontent.com/o/r/main/a.typograph.json',
    })
    expect(link.startsWith('https://jpollard-cs.github.io/typograph/?url=')).toBe(true)
  })

  it('normalizes index.html and ignores query/hash from the current page', () => {
    const link = buildShareLink({
      siteOrigin:
        'https://jpollard-cs.github.io/typograph/index.html?url=https%3A%2F%2Fold.example%2Fdoc.json#hash',
      documentUrl: 'https://raw.githubusercontent.com/o/r/main/a.typograph.json',
    })
    expect(link.startsWith('https://jpollard-cs.github.io/typograph/?url=')).toBe(true)
    expect(link).not.toContain('old.example')
    expect(link).not.toContain('#hash')
  })

  it('keeps a trailing slash on nested app paths', () => {
    const link = buildShareLink({
      siteOrigin: 'http://localhost:5173/app',
      documentUrl: 'https://raw.githubusercontent.com/o/r/main/a.typograph.json',
    })
    expect(link.startsWith('http://localhost:5173/app/?url=')).toBe(true)
  })

  it('keeps versioned and dotted directory segments', () => {
    expect(
      resolveShareSiteBase('https://example.com/v1.2').startsWith('https://example.com/v1.2/')
    ).toBe(true)
    expect(
      resolveShareSiteBase('https://example.com/.well-known').startsWith(
        'https://example.com/.well-known/'
      )
    ).toBe(true)
  })

  it('still strips real file segments from the site URL', () => {
    expect(
      resolveShareSiteBase('https://example.com/typograph/app.js').startsWith(
        'https://example.com/typograph/'
      )
    ).toBe(true)
  })
})

describe('readShareQueryParams', () => {
  it('reads url and integrity', () => {
    const params = readShareQueryParams(
      '?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fmain%2Fa.json&integrity=sha256-abc'
    )
    expect(params.url).toBe('https://raw.githubusercontent.com/o/r/main/a.json')
    expect(params.integrity).toBe('sha256-abc')
    expect(params.embed).toBe(false)
    expect(params.node).toBeNull()
    expect(params.parsedBlock).toBeNull()
  })

  it('reads focus, theme, cvd, and embed', () => {
    const params = readShareQueryParams(
      '?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fmain%2Fa.json&node=n1&block=typograph-chart%3A1&theme=light&cvd=blue-yellow&embed=1'
    )
    expect(params.node).toBe('n1')
    expect(params.block).toBe('typograph-chart:1')
    expect(params.parsedBlock).toEqual({
      kind: 'lang-index',
      language: 'typograph-chart',
      index: 1,
    })
    expect(params.theme).toBe('light')
    expect(params.cvd).toBe('blue-yellow')
    expect(params.embed).toBe(true)
  })

  it('treats whitespace-only url as absent', () => {
    expect(readShareQueryParams('?url=%20%09').url).toBeNull()
    expect(readShareQueryParams('?url=  ').url).toBeNull()
  })

  it('ignores unsupported theme/cvd values', () => {
    const params = readShareQueryParams('?theme=tron&cvd=deuteranopia&embed=no')
    expect(params.theme).toBeNull()
    expect(params.cvd).toBeNull()
    expect(params.embed).toBe(false)
  })
})
