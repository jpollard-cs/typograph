#!/usr/bin/env node

import { parseArgs } from 'node:util'
import { resolve } from 'node:path'

import { verifyCliReleaseDirectory } from './release/cli-release-artifacts.mjs'

async function main() {
  const { values } = parseArgs({
    allowPositionals: false,
    options: {
      commit: { type: 'string' },
      'created-at': { type: 'string' },
      directory: { type: 'string' },
      ref: { type: 'string' },
      'release-tag': { type: 'boolean', default: false },
    },
    strict: true,
  })
  for (const required of ['commit', 'created-at', 'directory', 'ref']) {
    if (!values[required]) throw new Error(`Missing required --${required} option`)
  }

  const manifest = await verifyCliReleaseDirectory({
    directory: resolve(values.directory),
    expectedSource: {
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
  console.error(
    `CLI release verification failed: ${error instanceof Error ? error.message : error}`
  )
  process.exitCode = 1
}
