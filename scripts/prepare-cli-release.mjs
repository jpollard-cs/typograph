#!/usr/bin/env node

import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'

import { prepareCliRelease } from './release/cli-release-artifacts.mjs'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

async function main() {
  const { values } = parseArgs({
    allowPositionals: false,
    options: {
      commit: { type: 'string' },
      'created-at': { type: 'string' },
      output: { type: 'string' },
      ref: { type: 'string' },
      'release-tag': { type: 'boolean', default: false },
    },
    strict: true,
  })
  for (const required of ['commit', 'created-at', 'output', 'ref']) {
    if (!values[required]) throw new Error(`Missing required --${required} option`)
  }

  const manifest = await prepareCliRelease({
    repositoryRoot,
    outputDirectory: resolve(values.output),
    source: {
      commit: values.commit,
      createdAt: values['created-at'],
      ref: values.ref,
    },
    releaseTag: values['release-tag'],
  })
  console.log(
    JSON.stringify({
      ok: true,
      package: `${manifest.package.name}@${manifest.package.version}`,
      tarball: manifest.package.artifact.file,
      sha256: manifest.package.artifact.sha256,
    })
  )
}

try {
  await main()
} catch (error) {
  console.error(`CLI release preparation failed: ${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
}
