import { afterEach, describe, expect, it, vi } from 'vitest'

import { createDocument } from '../../../core/document'
import { CliRuntimeClient } from '../runtimeClient'

import type { TGraphDoc } from '../../../core/graphSchema'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete window.__EMBEDDED_DIAGRAM__
  delete window.__TYPOGRAPH_CLI_RUNTIME__
  window.location.hash = ''
})

describe('CliRuntimeClient', () => {
  it('transitions to an error state when runtime document merging fails', async () => {
    vi.useFakeTimers()
    window.location.hash = '#token=abcdefghijklmnop'
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify(createDocument({ createdWith: '0.1.0' })), {
        headers: { etag: '"source"' },
        status: 200,
      })
    )
    vi.stubGlobal('fetch', fetchMock)

    const client = await CliRuntimeClient.connect('editor')
    client.install()
    window.__TYPOGRAPH_CLI_RUNTIME__?.persistDocument?.({} as TGraphDoc)
    await vi.advanceTimersByTimeAsync(150)

    expect(client.getSaveStatus()).toMatchObject({ state: 'error' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
