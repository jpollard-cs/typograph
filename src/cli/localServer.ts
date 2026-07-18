import { createHash, randomBytes } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import path from 'node:path'

import {
  MAX_DOCUMENT_FILE_BYTES,
  parseDocumentJsonBytes,
  readDocumentJson,
  writeDocumentFileAtomic,
} from './documentFiles'
import {
  applyLoopbackSecurityHeaders,
  assertSafeRequestTarget,
  assertSameOriginMutation,
  closeLoopbackServer,
  hasValidSessionToken,
  HttpError,
  listenOnLoopback,
  readBoundedRequestBody,
  sendLoopbackResponse,
} from './loopbackHttp'
import { loadVerifiedRuntimeAssets } from './runtimeAssets'
import {
  assertRuntimeCompatibility,
  inspectDocument,
  migrateDocument,
  parseCanonicalDocument,
  serializeDocument,
  type TTypographDocument,
} from '../core/document'

export interface LocalRuntimeServerOptions {
  documentPath: string
  port?: number
  readonly: boolean
  runtimeDirectory: string
  runtimeVersion: string
  sessionToken?: string
}

export interface LocalRuntimeServer {
  close(): Promise<void>
  documentPath: string
  origin: string
  port: number
  readonly: boolean
  server: Server
  sessionToken: string
  url: string
}

function sha256(value: Uint8Array | string): string {
  return createHash('sha256').update(value).digest('hex')
}

function etagForDigest(digest: string): string {
  return `"sha256-${digest}"`
}

function migrateForRuntime(raw: unknown, runtimeVersion: string): TTypographDocument {
  const inspection = inspectDocument(raw)
  const document =
    inspection.format === 'canonical'
      ? parseCanonicalDocument(raw)
      : migrateDocument(raw, { createdWith: runtimeVersion }).document
  assertRuntimeCompatibility(document, runtimeVersion)
  return document
}

export async function startLocalRuntimeServer(
  options: LocalRuntimeServerOptions
): Promise<LocalRuntimeServer> {
  const requestedPort = options.port ?? 0
  const canonicalDocumentPath = await realpath(path.resolve(options.documentPath))
  const loaded = await readDocumentJson(canonicalDocumentPath)
  const document = migrateForRuntime(loaded.value, options.runtimeVersion)
  let serializedDocument = serializeDocument(document)
  let sourceDigest = sha256(loaded.bytes)
  let documentEtag = etagForDigest(sourceDigest)
  const sessionToken = options.sessionToken ?? randomBytes(32).toString('base64url')
  const assets = await loadVerifiedRuntimeAssets(options.runtimeDirectory)
  const entryPath = options.readonly ? '/viewer.html' : '/editor.html'
  if (!assets.has(entryPath)) {
    throw new Error(`CLI runtime is missing ${entryPath.slice(1)}`)
  }

  let expectedHost = ''
  let expectedOrigin = ''
  const handleRequest = async (request: IncomingMessage, response: ServerResponse) => {
    try {
      if (request.headers.host !== expectedHost) {
        throw new HttpError(421, 'Unexpected Host header')
      }
      const rawTarget = request.url ?? '/'
      assertSafeRequestTarget(rawTarget)
      const requestUrl = new URL(rawTarget, expectedOrigin)
      const pathname = requestUrl.pathname

      if (pathname === '/api/document') {
        if (!hasValidSessionToken(request, sessionToken)) {
          throw new HttpError(401, 'Invalid session')
        }

        if (request.method === 'GET') {
          response.setHeader('ETag', documentEtag)
          response.setHeader('X-Typograph-Mode', options.readonly ? 'viewer' : 'editor')
          sendLoopbackResponse(response, 200, serializedDocument, 'application/json; charset=utf-8')
          return
        }

        if (request.method === 'PUT' && options.readonly) {
          throw new HttpError(404, 'Not found')
        }
        if (request.method !== 'PUT') {
          response.setHeader('Allow', options.readonly ? 'GET' : 'GET, PUT')
          throw new HttpError(405, 'Method not allowed')
        }
        assertSameOriginMutation(request, expectedOrigin)
        if (request.headers['if-match'] !== documentEtag) {
          throw new HttpError(412, 'Document version no longer matches')
        }
        const mediaType = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
        if (mediaType !== 'application/json') {
          throw new HttpError(415, 'Expected application/json')
        }

        const body = await readBoundedRequestBody(request, MAX_DOCUMENT_FILE_BYTES)
        let nextDocument: TTypographDocument
        try {
          const parsedBody = parseDocumentJsonBytes(body, '<request body>')
          nextDocument = parseCanonicalDocument(parsedBody.value)
          assertRuntimeCompatibility(nextDocument, options.runtimeVersion)
        } catch {
          throw new HttpError(400, 'Invalid Typograph document')
        }

        let currentSource
        try {
          currentSource = await readDocumentJson(canonicalDocumentPath)
        } catch {
          throw new HttpError(409, 'Source document changed or became unreadable')
        }
        if (sha256(currentSource.bytes) !== sourceDigest) {
          throw new HttpError(409, 'Source document changed outside Typograph')
        }

        const nextSerialized = serializeDocument(nextDocument)
        try {
          await writeDocumentFileAtomic(canonicalDocumentPath, nextSerialized)
        } catch {
          throw new HttpError(500, 'Unable to save document')
        }
        serializedDocument = nextSerialized
        sourceDigest = sha256(nextSerialized)
        documentEtag = etagForDigest(sourceDigest)
        response.setHeader('ETag', documentEtag)
        sendLoopbackResponse(response, 204)
        return
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.setHeader('Allow', 'GET, HEAD')
        throw new HttpError(405, 'Method not allowed')
      }
      if (requestUrl.search) throw new HttpError(404, 'Not found')

      const assetPath = pathname === '/' ? entryPath : pathname
      if (assetPath.endsWith('.html') && assetPath !== entryPath) {
        throw new HttpError(404, 'Not found')
      }
      const asset = assets.get(assetPath)
      if (!asset) throw new HttpError(404, 'Not found')

      if (request.method === 'HEAD') {
        applyLoopbackSecurityHeaders(response)
        response.statusCode = 200
        response.setHeader('Content-Length', asset.body.byteLength)
        response.setHeader('Content-Type', asset.contentType)
        response.end()
        return
      }
      sendLoopbackResponse(response, 200, asset.body, asset.contentType)
    } catch (error) {
      if (response.headersSent) {
        response.destroy()
        return
      }
      if (error instanceof HttpError) {
        sendLoopbackResponse(response, error.status, `${error.message}\n`)
        return
      }
      console.error('Unexpected CLI runtime server error', error)
      sendLoopbackResponse(response, 500, 'Internal server error\n')
    }
  }
  const server = createServer((request, response) => {
    void handleRequest(request, response)
  })
  const listening = await listenOnLoopback(server, requestedPort)
  expectedHost = listening.host
  expectedOrigin = listening.origin

  return {
    close: () => closeLoopbackServer(server),
    documentPath: canonicalDocumentPath,
    origin: expectedOrigin,
    port: listening.port,
    readonly: options.readonly,
    server,
    sessionToken,
    url: `${expectedOrigin}/#token=${encodeURIComponent(sessionToken)}`,
  }
}
