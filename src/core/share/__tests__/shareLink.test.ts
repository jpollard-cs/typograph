import { describe, expect, it } from 'vitest'

import { buildShareLink, readShareQueryParams, RemoteDocumentError } from '../index'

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

  it('rejects non-allowlisted document URLs', () => {
    expect(() =>
      buildShareLink({
        siteOrigin: 'https://typograph.dev',
        documentUrl: 'https://evil.example/doc.json',
      })
    ).toThrow(RemoteDocumentError)
  })

  it('strips path from site origin', () => {
    const link = buildShareLink({
      siteOrigin: 'http://localhost:5173/app/',
      documentUrl: 'https://raw.githubusercontent.com/o/r/main/a.typograph.json',
    })
    expect(link.startsWith('http://localhost:5173/?url=')).toBe(true)
  })
})

describe('readShareQueryParams', () => {
  it('reads url and integrity', () => {
    const params = readShareQueryParams(
      '?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fmain%2Fa.json&integrity=sha256-abc'
    )
    expect(params.url).toBe('https://raw.githubusercontent.com/o/r/main/a.json')
    expect(params.integrity).toBe('sha256-abc')
  })
})
