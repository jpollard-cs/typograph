import { afterEach, describe, expect, it, vi } from 'vitest'

import { deleteIndexedDatabase } from '../deleteIndexedDatabase'

describe('deleteIndexedDatabase', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('resolves when delete succeeds without blocking', async () => {
    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = {} as IDBOpenDBRequest
      queueMicrotask(() => {
        request.onsuccess?.(new Event('success'))
      })
      return request
    })

    await expect(deleteIndexedDatabase('doc-ok')).resolves.toBeUndefined()
  })

  it('resolves when onsuccess fires synchronously during deleteDatabase', async () => {
    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = {} as IDBOpenDBRequest
      Object.defineProperty(request, 'onsuccess', {
        configurable: true,
        set(handler: ((ev: Event) => void) | null) {
          if (handler) handler(new Event('success'))
        },
      })
      return request
    })

    await expect(deleteIndexedDatabase('doc-sync-ok')).resolves.toBeUndefined()
  })

  it('waits through onblocked and resolves when delete later succeeds', async () => {
    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = {} as IDBOpenDBRequest
      queueMicrotask(() => {
        request.onblocked?.(new Event('blocked') as IDBVersionChangeEvent)
      })
      queueMicrotask(() => {
        request.onsuccess?.(new Event('success'))
      })
      return request
    })

    await expect(deleteIndexedDatabase('doc-blocked-then-ok')).resolves.toBeUndefined()
  })

  it('rejects on delete error', async () => {
    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = {
        error: { message: 'boom' },
      } as IDBOpenDBRequest
      queueMicrotask(() => {
        request.onerror?.(new Event('error'))
      })
      return request
    })

    await expect(deleteIndexedDatabase('doc-error')).rejects.toThrow(/boom/)
  })

  it('rejects when delete stays blocked past the timeout', async () => {
    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = {} as IDBOpenDBRequest
      queueMicrotask(() => {
        request.onblocked?.(new Event('blocked') as IDBVersionChangeEvent)
      })
      return request
    })

    await expect(deleteIndexedDatabase('doc-stuck', { timeoutMs: 20 })).rejects.toThrow(
      /Timed out deleting database/
    )
  })
})
