const DEFAULT_DELETE_TIMEOUT_MS = 10_000

/**
 * Delete an IndexedDB database, waiting through `blocked` until connections close.
 *
 * Callers often dispose y-indexeddb (or other) connections just before delete.
 * Those closes are asynchronous, so `onblocked` commonly fires even when the
 * delete will succeed moments later. Rejecting on blocked caused "Failed to
 * clear diagrams" while a refresh still showed a wiped store.
 */
export function deleteIndexedDatabase(
  dbName: string,
  options?: { timeoutMs?: number }
): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available'))
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_DELETE_TIMEOUT_MS

  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(dbName)
    let settled = false
    // Hoist before settle so sync onsuccess/onerror (or sync setTimeout) cannot hit TDZ.
    let timer: ReturnType<typeof setTimeout> | undefined

    const settle = (cb: () => void) => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      cb()
    }

    req.onsuccess = () => settle(() => resolve())
    req.onerror = () =>
      settle(() => reject(new Error(req.error?.message ?? `Failed to delete database "${dbName}"`)))
    // Keep waiting — blocked means open connections; dispose should close them.
    req.onblocked = () => {
      // no-op: success/error/timeout will settle
    }

    timer = setTimeout(() => {
      settle(() =>
        reject(
          new Error(`Timed out deleting database "${dbName}" after ${timeoutMs}ms (still in use)`)
        )
      )
    }, timeoutMs)

    // Handlers may have settled synchronously while assigning; drop the unused timer.
    if (settled) {
      clearTimeout(timer)
      timer = undefined
    }
  })
}
