import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { documentRegistry } from '../DocumentRegistryService'

describe('DocumentRegistryService', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('removes registry entry only after database delete succeeds', async () => {
    documentRegistry.register({
      id: 'doc-delete-success',
      title: 'Delete Me',
      lastModified: Date.now(),
    })

    const deleteSpy = vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = {} as IDBOpenDBRequest
      queueMicrotask(() => {
        request.onsuccess?.(new Event('success'))
      })
      return request
    })

    await expect(documentRegistry.delete('doc-delete-success')).resolves.toBeUndefined()
    expect(deleteSpy).toHaveBeenCalledWith('doc-delete-success')
    expect(documentRegistry.get('doc-delete-success')).toBeUndefined()
  })

  it('removes registry entry after delete succeeds even if briefly blocked', async () => {
    documentRegistry.register({
      id: 'doc-delete-blocked',
      title: 'Blocked Doc',
      lastModified: Date.now(),
    })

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

    await expect(documentRegistry.delete('doc-delete-blocked')).resolves.toBeUndefined()
    expect(documentRegistry.get('doc-delete-blocked')).toBeUndefined()
  })

  it('keeps registry entry when delete errors', async () => {
    documentRegistry.register({
      id: 'doc-delete-error',
      title: 'Error Doc',
      lastModified: Date.now(),
    })

    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = {
        error: { message: 'delete failed' },
      } as IDBOpenDBRequest
      queueMicrotask(() => {
        request.onerror?.(new Event('error'))
      })
      return request
    })

    await expect(documentRegistry.delete('doc-delete-error')).rejects.toThrow(/delete failed/)
    expect(documentRegistry.get('doc-delete-error')).toEqual(
      expect.objectContaining({ id: 'doc-delete-error', title: 'Error Doc' })
    )
  })
})
