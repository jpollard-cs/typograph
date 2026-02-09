/**
 * Document Registry Service
 *
 * Manages the list of available diagrams using LocalStorage.
 * This is a lightweight meta-store separate from the heavy Yjs graph storage.
 */

export interface DocumentInfo {
  id: string
  title: string
  lastModified: number
  thumbnail?: string
}

const STORAGE_KEY = 'typograph_documents'
const LEGACY_ID = 'typograph-main'

export class DocumentRegistryService {
  private static instance: DocumentRegistryService

  private constructor() {}

  static getInstance(): DocumentRegistryService {
    if (!DocumentRegistryService.instance) {
      DocumentRegistryService.instance = new DocumentRegistryService()
    }
    return DocumentRegistryService.instance
  }

  /**
   * List all registered documents.
   * Auto-migrates legacy document if found in IndexedDB but not registry.
   */
  async list(): Promise<DocumentInfo[]> {
    let docs = this.loadFromStorage()

    // Check for legacy migration
    const hasLegacyInRegistry = docs.some((d) => d.id === LEGACY_ID)
    if (!hasLegacyInRegistry) {
      const hasLegacyInDB = await this.checkIdbExists(LEGACY_ID)
      if (hasLegacyInDB) {
        // Auto-register legacy doc
        const legacyDoc: DocumentInfo = {
          id: LEGACY_ID,
          title: 'My First Diagram', // Default title
          lastModified: Date.now(),
        }
        docs = [legacyDoc, ...docs]
        this.saveToStorage(docs)
      }
    }

    return docs.sort((a, b) => b.lastModified - a.lastModified)
  }

  get(id: string): DocumentInfo | undefined {
    // We reload from storage to ensure freshness
    return this.loadFromStorage().find((d) => d.id === id)
  }

  private listeners: Array<(docs: DocumentInfo[]) => void> = []

  subscribe(listener: (docs: DocumentInfo[]) => void): () => void {
    this.listeners.push(listener)
    // Immediately notify with current state
    listener(this.loadFromStorage())
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener)
    }
  }

  private notify(docs: DocumentInfo[]) {
    this.listeners.forEach((l) => l(docs))
  }

  register(info: DocumentInfo): void {
    const docs = this.loadFromStorage()
    const index = docs.findIndex((d) => d.id === info.id)

    if (index >= 0) {
      docs[index] = { ...docs[index], ...info }
    } else {
      docs.push(info)
    }

    this.saveToStorage(docs)
    this.notify(docs)
  }

  update(id: string, patch: Partial<DocumentInfo>): void {
    const docs = this.loadFromStorage()
    const index = docs.findIndex((d) => d.id === id)

    if (index >= 0) {
      docs[index] = { ...docs[index], ...patch, lastModified: Date.now() }
      this.saveToStorage(docs)
      this.notify(docs)
    }
  }

  async delete(id: string): Promise<void> {
    // Delete persistence first so registry and storage stay consistent on failure.
    // We need to delete the specific database used by y-indexeddb
    // The convention used by YjsGraphRepository is the docId as dbName
    await this.deleteDatabase(id)

    // Remove from registry after persistence deletion succeeds.
    const docs = this.loadFromStorage().filter((d) => d.id !== id)
    this.saveToStorage(docs)
    this.notify(docs)
  }

  private loadFromStorage(): DocumentInfo[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      return raw ? (JSON.parse(raw) as DocumentInfo[]) : []
    } catch {
      console.error('Failed to load document registry')
      return []
    }
  }

  private saveToStorage(docs: DocumentInfo[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(docs))
    } catch (e) {
      console.error('Failed to save document registry', e)
    }
  }

  private async checkIdbExists(dbName: string): Promise<boolean> {
    if (typeof indexedDB === 'undefined') return false

    // indexedDB.databases() returns a promise with a list of existing DBs
    // Note: Not supported in all browsers (e.g. Firefox), so fallback might be needed
    // or we assume legacy exists if we can open it?
    try {
      const dbs = await indexedDB.databases()
      return dbs.some((db) => db.name === dbName)
    } catch {
      // Avoid ghost docs when browser doesn't support indexedDB.databases().
      return false
    }
  }

  private deleteDatabase(dbName: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase(dbName)
      let settled = false
      const settle = (cb: () => void) => {
        if (settled) return
        settled = true
        cb()
      }

      req.onsuccess = () => settle(resolve)
      req.onerror = () =>
        settle(() =>
          reject(new Error(req.error?.message ?? `Failed to delete database "${dbName}"`))
        )
      req.onblocked = () => {
        settle(() =>
          reject(
            new Error(`Database "${dbName}" is currently in use. Please retry after closing it.`)
          )
        )
      }
    })
  }
}

export const documentRegistry = DocumentRegistryService.getInstance()
