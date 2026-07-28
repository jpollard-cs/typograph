import { describe, expect, it } from 'vitest'

import {
  ALLOWED_REMOTE_DOCUMENT_HOSTS,
  assertAllowedRemoteDocumentUrl,
  isAllowedRemoteDocumentHost,
  parseAllowedRemoteDocumentUrl,
  RemoteDocumentError,
} from '../index'

describe('parseAllowedRemoteDocumentUrl', () => {
  it('accepts allowlisted HTTPS hosts', () => {
    for (const host of ALLOWED_REMOTE_DOCUMENT_HOSTS) {
      const url = parseAllowedRemoteDocumentUrl(
        `https://${host}/owner/repo/main/doc.typograph.json`
      )
      expect(url.hostname).toBe(host)
      expect(url.protocol).toBe('https:')
    }
  })

  it('rejects http', () => {
    expect(() =>
      parseAllowedRemoteDocumentUrl('http://raw.githubusercontent.com/o/r/main/a.json')
    ).toThrow(RemoteDocumentError)
    try {
      parseAllowedRemoteDocumentUrl('http://raw.githubusercontent.com/o/r/main/a.json')
    } catch (error) {
      expect(error).toBeInstanceOf(RemoteDocumentError)
      expect((error as RemoteDocumentError).code).toBe('blocked-protocol')
    }
  })

  it('rejects evil / lookalike hosts', () => {
    const evil = [
      'https://evil.com/x.json',
      'https://raw.githubusercontent.com.evil.com/x.json',
      'https://notraw.githubusercontent.com/x.json',
      'https://githubusercontent.com/x.json',
      'https://gist.github.com/u/id/raw',
    ]
    for (const raw of evil) {
      expect(() => parseAllowedRemoteDocumentUrl(raw)).toThrow(RemoteDocumentError)
      try {
        parseAllowedRemoteDocumentUrl(raw)
      } catch (error) {
        expect((error as RemoteDocumentError).code).toBe('blocked-host')
      }
    }
  })

  it('rejects embedded credentials', () => {
    expect(() =>
      parseAllowedRemoteDocumentUrl('https://user:pass@raw.githubusercontent.com/o/r/main/a.json')
    ).toThrow(RemoteDocumentError)
  })

  it('rejects invalid URLs', () => {
    expect(() => parseAllowedRemoteDocumentUrl('not a url')).toThrow(RemoteDocumentError)
    expect(() => parseAllowedRemoteDocumentUrl('')).toThrow(RemoteDocumentError)
  })
})

describe('assertAllowedRemoteDocumentUrl (redirect targets)', () => {
  it('allows allowlisted https targets', () => {
    expect(() =>
      assertAllowedRemoteDocumentUrl(
        new URL('https://gist.githubusercontent.com/u/id/raw/file.typograph.json')
      )
    ).not.toThrow()
  })

  it('rejects redirect targets off the allowlist', () => {
    expect(() => assertAllowedRemoteDocumentUrl(new URL('https://evil.example/doc.json'))).toThrow(
      RemoteDocumentError
    )
    try {
      assertAllowedRemoteDocumentUrl(new URL('https://evil.example/doc.json'))
    } catch (error) {
      expect((error as RemoteDocumentError).code).toBe('redirect-blocked')
    }
  })

  it('rejects http redirect targets', () => {
    expect(() =>
      assertAllowedRemoteDocumentUrl(new URL('http://raw.githubusercontent.com/o/r/main/a.json'))
    ).toThrow(RemoteDocumentError)
  })
})

describe('isAllowedRemoteDocumentHost', () => {
  it('exact-match only', () => {
    expect(isAllowedRemoteDocumentHost('raw.githubusercontent.com')).toBe(true)
    expect(isAllowedRemoteDocumentHost('RAW.githubusercontent.com')).toBe(false)
    expect(isAllowedRemoteDocumentHost('cdn.raw.githubusercontent.com')).toBe(false)
  })
})
