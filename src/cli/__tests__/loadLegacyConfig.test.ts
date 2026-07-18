import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { DEFAULT_CONFIG } from '../../core/config'
import { loadLegacyConfig } from '../loadLegacyConfig'

const temporaryDirectories: string[] = []

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-legacy-config-'))
  temporaryDirectories.push(directory)
  return directory
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('loadLegacyConfig', () => {
  it('loads the nearest legacy config without putting Node imports in browser core', async () => {
    const root = await temporaryDirectory()
    const nested = path.join(root, 'diagrams', 'nested')
    await mkdir(nested, { recursive: true })
    await writeFile(
      path.join(root, 'typograph.json'),
      JSON.stringify({ nodeTypes: [{ type: 'service', label: 'Service' }] }),
      'utf8'
    )

    await expect(loadLegacyConfig(nested)).resolves.toEqual({
      nodeTypes: [{ type: 'service', label: 'Service' }],
    })
  })

  it('fails closed on malformed configs instead of silently using defaults', async () => {
    const root = await temporaryDirectory()
    await writeFile(path.join(root, 'typograph.json'), '{not-json', 'utf8')

    await expect(loadLegacyConfig(root)).rejects.toBeInstanceOf(SyntaxError)
  })

  it('returns built-in defaults when no legacy config exists', async () => {
    const root = await temporaryDirectory()
    await expect(loadLegacyConfig(root)).resolves.toBe(DEFAULT_CONFIG)
  })
})
