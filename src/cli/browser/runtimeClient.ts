import {
  mergeRuntimeGraphDocument,
  parseCanonicalDocument,
  serializeDocument,
  toRuntimeGraphDocument,
  type TTypographDocument,
} from '../../core/document'

import type { TGraphDoc } from '../../core/graphSchema'

export type CliRuntimeMode = 'editor' | 'viewer'
export type CliSaveStatus =
  { state: 'idle' } | { state: 'saving' } | { state: 'saved' } | { state: 'error'; message: string }

type SaveStatusListener = () => void

function readSessionToken(): string {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
  if (!token || !/^[A-Za-z0-9_-]{16,256}$/.test(token)) {
    throw new Error('This local Typograph session URL is missing a valid token.')
  }
  return token
}

async function responseError(response: Response): Promise<Error> {
  const detail = (await response.text()).trim()
  return new Error(detail || `Local Typograph server returned HTTP ${response.status}`)
}

export class CliRuntimeClient {
  private blocked = false
  private document: TTypographDocument
  private etag: string
  private readonly listeners = new Set<SaveStatusListener>()
  private pendingDocument: TGraphDoc | undefined
  private saveTimer: number | undefined
  private status: CliSaveStatus

  private constructor(
    readonly mode: CliRuntimeMode,
    private readonly sessionToken: string,
    document: TTypographDocument,
    etag: string
  ) {
    this.document = document
    this.etag = etag
    this.status = mode === 'viewer' ? { state: 'idle' } : { state: 'saved' }
  }

  static async connect(mode: CliRuntimeMode): Promise<CliRuntimeClient> {
    const sessionToken = readSessionToken()
    const response = await fetch('/api/document', {
      cache: 'no-store',
      credentials: 'omit',
      headers: { 'X-Typograph-Session': sessionToken },
    })
    if (!response.ok) throw await responseError(response)
    const etag = response.headers.get('etag')
    if (!etag) throw new Error('Local Typograph server did not provide a document version.')
    const document = parseCanonicalDocument((await response.json()) as unknown)
    return new CliRuntimeClient(mode, sessionToken, document, etag)
  }

  install(): TGraphDoc {
    const graphDocument = toRuntimeGraphDocument(this.document)
    window.__EMBEDDED_DIAGRAM__ = graphDocument
    window.__TYPOGRAPH_CLI_RUNTIME__ = {
      mode: this.mode,
      persistDocument:
        this.mode === 'editor' ? (document) => this.queueDocumentSave(document) : undefined,
    }
    return graphDocument
  }

  getSaveStatus = (): CliSaveStatus => this.status

  subscribeToSaveStatus = (listener: SaveStatusListener): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private setStatus(status: CliSaveStatus): void {
    this.status = status
    this.listeners.forEach((listener) => listener())
  }

  private queueDocumentSave(document: TGraphDoc): void {
    if (this.mode !== 'editor' || this.blocked) return
    this.pendingDocument = document
    this.setStatus({ state: 'saving' })
    if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer)
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = undefined
      void this.flushDocumentSave()
    }, 150)
  }

  private async flushDocumentSave(): Promise<void> {
    const runtimeDocument = this.pendingDocument
    if (!runtimeDocument || this.blocked) return
    this.pendingDocument = undefined

    try {
      const nextDocument = mergeRuntimeGraphDocument(this.document, runtimeDocument)
      const response = await fetch('/api/document', {
        body: serializeDocument(nextDocument),
        cache: 'no-store',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          'If-Match': this.etag,
          'X-Typograph-Session': this.sessionToken,
        },
        method: 'PUT',
      })
      if (!response.ok) throw await responseError(response)
      const etag = response.headers.get('etag')
      if (!etag) throw new Error('Saved document response did not include a version.')

      this.document = nextDocument
      this.etag = etag
      if (this.pendingDocument) {
        await this.flushDocumentSave()
      } else {
        this.setStatus({ state: 'saved' })
      }
    } catch (error) {
      this.blocked = true
      this.pendingDocument = undefined
      this.setStatus({
        state: 'error',
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
}
