// @vitest-environment node

import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { startMermaidRenderServer } from '../MermaidRenderServer'

const SESSION_TOKEN = 'test_session_token_0123456789abcdef'
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)
const temporaryDirectories: string[] = []

async function runtimeDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-mermaid-server-'))
  temporaryDirectories.push(directory)
  const html = Buffer.from('<!doctype html><title>renderer</title>')
  await writeFile(path.join(directory, 'mermaid-renderer.html'), html)
  await writeFile(
    path.join(directory, 'asset-manifest.json'),
    JSON.stringify({
      files: {
        'mermaid-renderer.html': {
          bytes: html.byteLength,
          sha256: createHash('sha256').update(html).digest('hex'),
        },
      },
      schemaVersion: 1,
    })
  )
  return directory
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true }))
  )
})

describe('MermaidRenderServer', () => {
  it('requires its session token and accepts one same-origin PNG result', async () => {
    const server = await startMermaidRenderServer({
      job: {
        background: '#ffffff',
        scale: 2,
        source: 'flowchart LR\nA --> B',
        theme: 'default',
      },
      runtimeDirectory: await runtimeDirectory(),
      sessionToken: SESSION_TOKEN,
    })

    try {
      const unauthorized = await fetch(`${server.origin}/api/render-job`)
      expect(unauthorized.status).toBe(401)

      const job = await fetch(`${server.origin}/api/render-job`, {
        headers: { 'X-Typograph-Session': SESSION_TOKEN },
      })
      expect(job.status).toBe(200)
      await expect(job.json()).resolves.toEqual({
        background: '#ffffff',
        scale: 2,
        source: 'flowchart LR\nA --> B',
        theme: 'default',
      })

      const crossOrigin = await fetch(`${server.origin}/api/render-result`, {
        body: ONE_PIXEL_PNG,
        headers: {
          'Content-Type': 'image/png',
          Origin: 'https://attacker.example',
          'X-Typograph-Layout-Engine': 'elk',
          'X-Typograph-Session': SESSION_TOKEN,
        },
        method: 'POST',
      })
      expect(crossOrigin.status).toBe(403)

      const accepted = await fetch(`${server.origin}/api/render-result`, {
        body: ONE_PIXEL_PNG,
        headers: {
          'Content-Type': 'image/png',
          Origin: server.origin,
          'X-Typograph-Layout-Engine': 'elk',
          'X-Typograph-Session': SESSION_TOKEN,
        },
        method: 'POST',
      })
      expect(accepted.status).toBe(204)
      await expect(server.outcome).resolves.toEqual({
        ok: true,
        value: {
          bytes: ONE_PIXEL_PNG,
          height: 1,
          layoutEngine: 'elk',
          width: 1,
        },
      })
    } finally {
      await server.close()
    }
  })
})
