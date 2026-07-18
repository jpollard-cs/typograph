import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import path from 'node:path'

import {
  MAX_DOCUMENT_FILE_BYTES,
  parseDocumentJsonBytes,
  readDocumentJson,
  writeDocumentFileAtomic,
} from './documentFiles'
import {
  assertRuntimeCompatibility,
  inspectDocument,
  migrateDocument,
  parseCanonicalDocument,
  serializeDocument,
  type TTypographDocument,
} from '../core/document'

const LOOPBACK_HOST = '127.0.0.1'
const SESSION_HEADER = 'x-typograph-session'
const MAX_RUNTIME_ASSETS = 256
const MAX_RUNTIME_ASSET_BYTES = 64 * 1024 * 1024

interface RuntimeAssetManifest {
  schemaVersion: 1
  files: Record<string, { bytes: number; sha256: string }>
}

interface RuntimeAsset {
  body: Buffer
  contentType: string
}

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

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

function sha256(value: Uint8Array | string): string {
  return createHash('sha256').update(value).digest('hex')
}

function etagForDigest(digest: string): string {
  return `"sha256-${digest}"`
}

function contentTypeFor(fileName: string): string {
  switch (path.extname(fileName).toLowerCase()) {
    case '.css':
      return 'text/css; charset=utf-8'
    case '.html':
      return 'text/html; charset=utf-8'
    case '.js':
      return 'text/javascript; charset=utf-8'
    case '.json':
      return 'application/json; charset=utf-8'
    case '.svg':
      return 'image/svg+xml'
    case '.wasm':
      return 'application/wasm'
    case '.woff2':
      return 'font/woff2'
    default:
      return 'application/octet-stream'
  }
}

function isSafeManifestPath(fileName: string): boolean {
  if (!fileName || fileName.startsWith('/') || fileName.includes('\\')) return false
  const segments = fileName.split('/')
  return segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

function isContainedPath(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate)
  return relative !== '' && !relative.startsWith(`..${path.sep}`) && relative !== '..'
}

async function loadRuntimeAssets(runtimeDirectory: string): Promise<Map<string, RuntimeAsset>> {
  const root = await realpath(path.resolve(runtimeDirectory))
  const manifestPath = path.join(root, 'asset-manifest.json')
  const manifestBytes = await readFile(manifestPath)
  if (manifestBytes.byteLength > 1024 * 1024) {
    throw new Error('CLI runtime asset manifest exceeds 1 MiB')
  }

  const parsed = JSON.parse(manifestBytes.toString('utf8')) as Partial<RuntimeAssetManifest>
  if (parsed.schemaVersion !== 1 || !parsed.files || typeof parsed.files !== 'object') {
    throw new Error('CLI runtime asset manifest is invalid')
  }

  const entries = Object.entries(parsed.files)
  if (entries.length === 0 || entries.length > MAX_RUNTIME_ASSETS) {
    throw new Error(`CLI runtime asset manifest must contain 1-${MAX_RUNTIME_ASSETS} files`)
  }

  const assets = new Map<string, RuntimeAsset>()
  let totalBytes = 0
  for (const [fileName, metadata] of entries) {
    if (
      !isSafeManifestPath(fileName) ||
      !metadata ||
      !Number.isSafeInteger(metadata.bytes) ||
      metadata.bytes < 0 ||
      !/^[a-f0-9]{64}$/.test(metadata.sha256)
    ) {
      throw new Error(`CLI runtime asset manifest entry '${fileName}' is invalid`)
    }

    const candidate = path.resolve(root, ...fileName.split('/'))
    if (!isContainedPath(root, candidate)) {
      throw new Error(`CLI runtime asset '${fileName}' escapes its package directory`)
    }
    const stats = await lstat(candidate)
    if (!stats.isFile() || stats.isSymbolicLink()) {
      throw new Error(`CLI runtime asset '${fileName}' is not a regular file`)
    }
    const canonicalPath = await realpath(candidate)
    if (!isContainedPath(root, canonicalPath)) {
      throw new Error(`CLI runtime asset '${fileName}' escapes its package directory`)
    }

    const body = await readFile(canonicalPath)
    totalBytes += body.byteLength
    if (
      body.byteLength !== metadata.bytes ||
      sha256(body) !== metadata.sha256 ||
      totalBytes > MAX_RUNTIME_ASSET_BYTES
    ) {
      throw new Error(`CLI runtime asset '${fileName}' failed its integrity check`)
    }
    assets.set(`/${fileName}`, { body, contentType: contentTypeFor(fileName) })
  }

  return assets
}

function hasValidToken(request: IncomingMessage, expectedToken: string): boolean {
  const supplied = request.headers[SESSION_HEADER]
  if (typeof supplied !== 'string') return false
  const expectedBytes = Buffer.from(expectedToken)
  const suppliedBytes = Buffer.from(supplied)
  return (
    expectedBytes.byteLength === suppliedBytes.byteLength &&
    timingSafeEqual(expectedBytes, suppliedBytes)
  )
}

function assertSafeRequestTarget(rawTarget: string): void {
  const rawPath = rawTarget.split('?', 1)[0]
  let decoded: string
  try {
    decoded = decodeURIComponent(rawPath)
  } catch {
    throw new HttpError(400, 'Malformed request path')
  }
  if (decoded.includes('\\') || decoded.split('/').includes('..') || decoded.includes('\0')) {
    throw new HttpError(400, 'Unsafe request path')
  }
}

function applySecurityHeaders(response: ServerResponse): void {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; worker-src 'self' blob:; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  )
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(), payment=()')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('X-Frame-Options', 'DENY')
}

function send(
  response: ServerResponse,
  status: number,
  body: Uint8Array | string = '',
  contentType = 'text/plain; charset=utf-8'
): void {
  const bytes = typeof body === 'string' ? Buffer.from(body) : body
  applySecurityHeaders(response)
  response.statusCode = status
  response.setHeader('Content-Length', bytes.byteLength)
  response.setHeader('Content-Type', contentType)
  response.end(bytes)
}

async function readRequestBody(request: IncomingMessage): Promise<Buffer> {
  const declaredLength = request.headers['content-length']
  if (declaredLength) {
    const parsedLength = Number(declaredLength)
    if (!Number.isSafeInteger(parsedLength) || parsedLength < 0) {
      throw new HttpError(400, 'Invalid Content-Length')
    }
    if (parsedLength > MAX_DOCUMENT_FILE_BYTES) {
      throw new HttpError(413, 'Document request body is too large')
    }
  }

  const chunks: Buffer[] = []
  let totalBytes = 0
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
    totalBytes += bytes.byteLength
    if (totalBytes > MAX_DOCUMENT_FILE_BYTES) {
      throw new HttpError(413, 'Document request body is too large')
    }
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, totalBytes)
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
  if (!Number.isSafeInteger(requestedPort) || requestedPort < 0 || requestedPort > 65_535) {
    throw new Error(`Invalid port '${requestedPort}'`)
  }

  const canonicalDocumentPath = await realpath(path.resolve(options.documentPath))
  const loaded = await readDocumentJson(canonicalDocumentPath)
  const document = migrateForRuntime(loaded.value, options.runtimeVersion)
  let serializedDocument = serializeDocument(document)
  let sourceDigest = sha256(loaded.bytes)
  let documentEtag = etagForDigest(sourceDigest)
  const sessionToken = options.sessionToken ?? randomBytes(32).toString('base64url')
  const assets = await loadRuntimeAssets(options.runtimeDirectory)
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
        if (!hasValidToken(request, sessionToken)) {
          throw new HttpError(401, 'Invalid session')
        }

        if (request.method === 'GET') {
          response.setHeader('ETag', documentEtag)
          response.setHeader('X-Typograph-Mode', options.readonly ? 'viewer' : 'editor')
          send(response, 200, serializedDocument, 'application/json; charset=utf-8')
          return
        }

        if (request.method === 'PUT' && options.readonly) {
          throw new HttpError(404, 'Not found')
        }
        if (request.method !== 'PUT') {
          response.setHeader('Allow', options.readonly ? 'GET' : 'GET, PUT')
          throw new HttpError(405, 'Method not allowed')
        }
        if (request.headers.origin !== expectedOrigin) {
          throw new HttpError(403, 'Unexpected Origin header')
        }
        const fetchSite = request.headers['sec-fetch-site']
        if (fetchSite && fetchSite !== 'same-origin') {
          throw new HttpError(403, 'Cross-site write refused')
        }
        if (request.headers['if-match'] !== documentEtag) {
          throw new HttpError(412, 'Document version no longer matches')
        }
        const mediaType = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
        if (mediaType !== 'application/json') {
          throw new HttpError(415, 'Expected application/json')
        }

        const body = await readRequestBody(request)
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
        send(response, 204)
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
        applySecurityHeaders(response)
        response.statusCode = 200
        response.setHeader('Content-Length', asset.body.byteLength)
        response.setHeader('Content-Type', asset.contentType)
        response.end()
        return
      }
      send(response, 200, asset.body, asset.contentType)
    } catch (error) {
      if (response.headersSent) {
        response.destroy()
        return
      }
      if (error instanceof HttpError) {
        send(response, error.status, `${error.message}\n`)
        return
      }
      console.error('Unexpected CLI runtime server error', error)
      send(response, 500, 'Internal server error\n')
    }
  }
  const server = createServer((request, response) => {
    void handleRequest(request, response)
  })

  server.maxHeadersCount = 64
  server.headersTimeout = 10_000
  server.requestTimeout = 30_000
  server.on('clientError', (_error, socket) => {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
  })

  await new Promise<void>((resolveListen, rejectListen) => {
    const onError = (error: Error) => {
      server.off('listening', onListening)
      rejectListen(error)
    }
    const onListening = () => {
      server.off('error', onError)
      resolveListen()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(requestedPort, LOOPBACK_HOST)
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
    throw new Error('Unable to determine local Typograph server address')
  }
  const port = address.port
  expectedHost = `${LOOPBACK_HOST}:${port}`
  expectedOrigin = `http://${expectedHost}`

  return {
    close: () =>
      new Promise<void>((resolveClose, rejectClose) => {
        server.close((error) => (error ? rejectClose(error) : resolveClose()))
      }),
    documentPath: canonicalDocumentPath,
    origin: expectedOrigin,
    port,
    readonly: options.readonly,
    server,
    sessionToken,
    url: `${expectedOrigin}/#token=${encodeURIComponent(sessionToken)}`,
  }
}
