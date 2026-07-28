import { describe, expect, it, vi } from 'vitest'

import { MAX_DOCUMENT_FILE_BYTES } from '../../json/jsonSafety'
import { fetchRemoteDocument, RemoteDocumentError } from '../index'

function jsonResponse(
  body: string,
  init: {
    status?: number
    url?: string
    headers?: Record<string, string>
  } = {}
): Response {
  const headers = new Headers({
    'content-type': 'application/json',
    ...(init.headers ?? {}),
  })
  const response = new Response(body, {
    status: init.status ?? 200,
    headers,
  })
  Object.defineProperty(response, 'url', {
    value: init.url ?? 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
  })
  return response
}

function mockFetch(response: Response): typeof fetch {
  return vi.fn(() => Promise.resolve(response))
}

describe('fetchRemoteDocument', () => {
  it('fetches, parses, and returns a graph doc (mocked fetch)', async () => {
    const payload = JSON.stringify({
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Remote',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
    })
    const fetchImpl = vi.fn(() =>
      Promise.resolve(
        jsonResponse(payload, {
          url: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
        })
      )
    )

    const result = await fetchRemoteDocument(
      'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
      { fetchImpl: fetchImpl as unknown as typeof fetch }
    )

    expect(fetchImpl).toHaveBeenCalledOnce()
    const callArgs = fetchImpl.mock.calls[0] as unknown as [string, RequestInit?]
    expect(callArgs[1]).toMatchObject({
      method: 'GET',
      redirect: 'follow',
      credentials: 'omit',
    })
    expect(result.doc.title).toBe('Remote')
    expect(result.finalUrl).toContain('raw.githubusercontent.com')
  })

  it('rejects when final response URL host is not allowlisted', async () => {
    await expect(
      fetchRemoteDocument('https://raw.githubusercontent.com/o/r/main/doc.typograph.json', {
        fetchImpl: mockFetch(jsonResponse('{}', { url: 'https://evil.example/stolen.json' })),
      })
    ).rejects.toMatchObject({ code: 'redirect-blocked' })
  })

  it('rejects Content-Length over the document byte cap', async () => {
    await expect(
      fetchRemoteDocument('https://raw.githubusercontent.com/o/r/main/doc.typograph.json', {
        fetchImpl: mockFetch(
          jsonResponse('{}', {
            headers: { 'content-length': String(MAX_DOCUMENT_FILE_BYTES + 1) },
          })
        ),
      })
    ).rejects.toMatchObject({ code: 'file-too-large' })
  })

  it('rejects HTML content-type', async () => {
    await expect(
      fetchRemoteDocument('https://raw.githubusercontent.com/o/r/main/doc.typograph.json', {
        fetchImpl: mockFetch(
          jsonResponse('<!doctype html><html></html>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
          })
        ),
      })
    ).rejects.toMatchObject({ code: 'invalid-content-type' })
  })

  it('rejects invalid JSON bodies', async () => {
    await expect(
      fetchRemoteDocument('https://raw.githubusercontent.com/o/r/main/doc.typograph.json', {
        fetchImpl: mockFetch(jsonResponse('not-json')),
      })
    ).rejects.toBeInstanceOf(RemoteDocumentError)
  })

  it('rejects http request URLs before fetch', async () => {
    const fetchImpl = vi.fn()
    await expect(
      fetchRemoteDocument('http://raw.githubusercontent.com/o/r/main/doc.typograph.json', {
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({ code: 'blocked-protocol' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
