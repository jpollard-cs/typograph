import { timingSafeEqual } from 'node:crypto'

import type { IncomingMessage, Server, ServerResponse } from 'node:http'

export const LOOPBACK_HOST = '127.0.0.1'
export const SESSION_HEADER = 'x-typograph-session'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export function hasValidSessionToken(request: IncomingMessage, expectedToken: string): boolean {
  const supplied = request.headers[SESSION_HEADER]
  if (typeof supplied !== 'string') return false
  const expectedBytes = Buffer.from(expectedToken)
  const suppliedBytes = Buffer.from(supplied)
  return (
    expectedBytes.byteLength === suppliedBytes.byteLength &&
    timingSafeEqual(expectedBytes, suppliedBytes)
  )
}

export function assertSafeRequestTarget(rawTarget: string): void {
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

export function assertSameOriginMutation(request: IncomingMessage, expectedOrigin: string): void {
  if (request.headers.origin !== expectedOrigin) {
    throw new HttpError(403, 'Unexpected Origin header')
  }
  const fetchSite = request.headers['sec-fetch-site']
  if (fetchSite && fetchSite !== 'same-origin') {
    throw new HttpError(403, 'Cross-site write refused')
  }
}

export function applyLoopbackSecurityHeaders(response: ServerResponse): void {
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

export function sendLoopbackResponse(
  response: ServerResponse,
  status: number,
  body: Uint8Array | string = '',
  contentType = 'text/plain; charset=utf-8'
): void {
  const bytes = typeof body === 'string' ? Buffer.from(body) : body
  applyLoopbackSecurityHeaders(response)
  response.statusCode = status
  response.setHeader('Content-Length', bytes.byteLength)
  response.setHeader('Content-Type', contentType)
  response.end(bytes)
}

export async function readBoundedRequestBody(
  request: IncomingMessage,
  maxBytes: number
): Promise<Buffer> {
  const declaredLength = request.headers['content-length']
  if (declaredLength) {
    const parsedLength = Number(declaredLength)
    if (!Number.isSafeInteger(parsedLength) || parsedLength < 0) {
      throw new HttpError(400, 'Invalid Content-Length')
    }
    if (parsedLength > maxBytes) throw new HttpError(413, 'Request body is too large')
  }

  const chunks: Buffer[] = []
  let totalBytes = 0
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
    totalBytes += bytes.byteLength
    if (totalBytes > maxBytes) throw new HttpError(413, 'Request body is too large')
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, totalBytes)
}

export function configureLoopbackServer(server: Server): void {
  server.maxHeadersCount = 64
  server.headersTimeout = 10_000
  server.requestTimeout = 30_000
  server.on('clientError', (_error, socket) => {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
  })
}

export async function listenOnLoopback(
  server: Server,
  requestedPort: number
): Promise<{ readonly host: string; readonly origin: string; readonly port: number }> {
  if (!Number.isSafeInteger(requestedPort) || requestedPort < 0 || requestedPort > 65_535) {
    throw new Error(`Invalid port '${requestedPort}'`)
  }
  configureLoopbackServer(server)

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
    await closeLoopbackServer(server)
    throw new Error('Unable to determine local Typograph server address')
  }
  const host = `${LOOPBACK_HOST}:${address.port}`
  return { host, origin: `http://${host}`, port: address.port }
}

export function closeLoopbackServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
}
