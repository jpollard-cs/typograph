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

  it('rejects when database deletion is blocked and keeps registry entry', async () => {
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
      return request
    })

    await expect(documentRegistry.delete('doc-delete-blocked')).rejects.toThrow(/currently in use/i)
    expect(documentRegistry.get('doc-delete-blocked')).toEqual(
      expect.objectContaining({ id: 'doc-delete-blocked', title: 'Blocked Doc' })
    )
  })
})
