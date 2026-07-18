// @vitest-environment node

import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { createDocument, serializeDocument } from '../../core/document'
import { startLocalRuntimeServer, type LocalRuntimeServer } from '../localServer'

async function createRuntimeDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-runtime-'))
  const files = {
    'editor.html': '<!doctype html><div id="root">editor</div>\n',
    'viewer.html': '<!doctype html><div id="root">viewer</div>\n',
    'assets/runtime.js': 'export const runtime = true\n',
  }

  for (const [fileName, content] of Object.entries(files)) {
    const filePath = path.join(directory, fileName)
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, content, 'utf8')
  }

  await writeFile(
    path.join(directory, 'asset-manifest.json'),
    `${JSON.stringify({
      schemaVersion: 1,
      files: Object.fromEntries(
        Object.entries(files).map(([fileName, content]) => [
          fileName,
          {
            bytes: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ])
      ),
    })}\n`,
    'utf8'
  )
  return directory
}

async function createDocumentFile(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-document-'))
  const filePath = path.join(directory, 'diagram.typograph.json')
  await writeFile(
    filePath,
    serializeDocument(createDocument({ createdWith: '0.1.0', title: 'Initial' })),
    'utf8'
  )
  return filePath
}

async function start(readonly: boolean): Promise<LocalRuntimeServer> {
  return startLocalRuntimeServer({
    documentPath: await createDocumentFile(),
    readonly,
    runtimeDirectory: await createRuntimeDirectory(),
    runtimeVersion: '0.1.0',
    sessionToken: 'test-session-token',
  })
}

describe('local CLI runtime server', () => {
  let activeServer: LocalRuntimeServer | undefined

  afterEach(async () => {
    await activeServer?.close()
    activeServer = undefined
  })

  it('serves only the selected viewer entry and token-protected document', async () => {
    activeServer = await start(true)

    const index = await fetch(activeServer.origin)
    expect(index.status).toBe(200)
    expect(await index.text()).toContain('viewer')
    expect(index.headers.get('content-security-policy')).toContain("default-src 'none'")

    expect((await fetch(`${activeServer.origin}/editor.html`)).status).toBe(404)
    expect((await fetch(`${activeServer.origin}/asset-manifest.json`)).status).toBe(404)
    expect((await fetch(`${activeServer.origin}/api/document`)).status).toBe(401)

    const documentResponse = await fetch(`${activeServer.origin}/api/document`, {
      headers: { 'X-Typograph-Session': activeServer.sessionToken },
    })
    expect(documentResponse.status).toBe(200)
    expect((await documentResponse.json()).title).toBe('Initial')

    const putResponse = await fetch(`${activeServer.origin}/api/document`, {
      body: serializeDocument(createDocument({ createdWith: '0.1.0', title: 'Changed' })),
      headers: {
        'Content-Type': 'application/json',
        'If-Match': documentResponse.headers.get('etag') ?? '',
        Origin: activeServer.origin,
        'X-Typograph-Session': activeServer.sessionToken,
      },
      method: 'PUT',
    })
    expect(putResponse.status).toBe(404)
    expect(await readFile(activeServer.documentPath, 'utf8')).toContain('Initial')
  })

  it('validates origin and version before atomically saving canonical JSON', async () => {
    activeServer = await start(false)
    const headers = { 'X-Typograph-Session': activeServer.sessionToken }
    const initial = await fetch(`${activeServer.origin}/api/document`, { headers })
    const etag = initial.headers.get('etag') ?? ''
    const changed = serializeDocument(createDocument({ createdWith: '0.1.0', title: 'Changed' }))

    const missingOrigin = await fetch(`${activeServer.origin}/api/document`, {
      body: changed,
      headers: { ...headers, 'Content-Type': 'application/json', 'If-Match': etag },
      method: 'PUT',
    })
    expect(missingOrigin.status).toBe(403)

    const saved = await fetch(`${activeServer.origin}/api/document`, {
      body: changed,
      headers: {
        ...headers,
        'Content-Type': 'application/json; charset=utf-8',
        'If-Match': etag,
        Origin: activeServer.origin,
      },
      method: 'PUT',
    })
    expect(saved.status).toBe(204)
    expect(JSON.parse(await readFile(activeServer.documentPath, 'utf8')).title).toBe('Changed')

    await writeFile(activeServer.documentPath, changed.replace('Changed', 'External'), 'utf8')
    const conflict = await fetch(`${activeServer.origin}/api/document`, {
      body: changed.replace('Changed', 'Second edit'),
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        'If-Match': saved.headers.get('etag') ?? '',
        Origin: activeServer.origin,
      },
      method: 'PUT',
    })
    expect(conflict.status).toBe(409)
    expect(await readFile(activeServer.documentPath, 'utf8')).toContain('External')
  })

  it('rejects unsafe request JSON and tampered packaged assets', async () => {
    activeServer = await start(false)
    const initial = await fetch(`${activeServer.origin}/api/document`, {
      headers: { 'X-Typograph-Session': activeServer.sessionToken },
    })
    const unsafe = await fetch(`${activeServer.origin}/api/document`, {
      body: '{"kind":"typograph.document","__proto__":{}}',
      headers: {
        'Content-Type': 'application/json',
        'If-Match': initial.headers.get('etag') ?? '',
        Origin: activeServer.origin,
        'X-Typograph-Session': activeServer.sessionToken,
      },
      method: 'PUT',
    })
    expect(unsafe.status).toBe(400)
    expect(await unsafe.text()).toBe('Invalid Typograph document\n')

    await activeServer.close()
    activeServer = undefined
    const runtimeDirectory = await createRuntimeDirectory()
    await writeFile(path.join(runtimeDirectory, 'viewer.html'), 'tampered', 'utf8')
    await expect(
      startLocalRuntimeServer({
        documentPath: await createDocumentFile(),
        readonly: true,
        runtimeDirectory,
        runtimeVersion: '0.1.0',
      })
    ).rejects.toThrow(/integrity check/)
  })
})
