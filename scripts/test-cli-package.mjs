#!/usr/bin/env node

import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const packageRoot = join(repositoryRoot, 'packages/cli')
const temporaryRoot = mkdtempSync(join(tmpdir(), 'typograph-cli-pack-'))

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: options.cwd ?? temporaryRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      NO_COLOR: '1',
      npm_config_cache: join(temporaryRoot, 'npm-cache'),
    },
    stdio: options.stdio ?? 'pipe',
  })
}

try {
  const packDirectory = join(temporaryRoot, 'pack')
  mkdirSync(packDirectory)
  const dryRun = JSON.parse(run('pnpm', ['pack', '--dry-run', '--json'], { cwd: packageRoot }))
  const packedFiles = dryRun.files.map((file) => file.path).sort()
  const expectedFiles = [
    'README.md',
    'dist/typograph.js',
    'package.json',
    'schema/typograph-document.schema.json',
  ]
  if (JSON.stringify(packedFiles) !== JSON.stringify(expectedFiles)) {
    throw new Error(`Unexpected packed files: ${packedFiles.join(', ')}`)
  }
  run('pnpm', ['pack', '--pack-destination', packDirectory], { cwd: packageRoot })
  const tarballs = readdirSync(packDirectory).filter((name) => name.endsWith('.tgz'))
  if (tarballs.length !== 1)
    throw new Error(`Expected one package tarball, found ${tarballs.length}`)

  const tarball = join(packDirectory, tarballs[0])
  const tarballBytes = statSync(tarball).size
  if (tarballBytes > 2 * 1024 * 1024) {
    throw new Error('Packed CLI exceeds the initial 2 MiB size budget')
  }

  const consumerDirectory = join(temporaryRoot, 'consumer')
  writeFileSync(join(temporaryRoot, 'package.json'), '{}\n')
  run('npm', [
    'install',
    '--offline',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    '--package-lock=false',
    '--prefix',
    consumerDirectory,
    tarball,
  ])

  const installedRoot = join(consumerDirectory, 'node_modules/@typograph/cli')
  const installedPackage = JSON.parse(readFileSync(join(installedRoot, 'package.json'), 'utf8'))
  if (installedPackage.scripts || installedPackage.dependencies) {
    throw new Error('Published CLI must not contain lifecycle scripts or runtime dependencies')
  }
  if (!statSync(join(installedRoot, 'schema/typograph-document.schema.json')).isFile()) {
    throw new Error('Published CLI is missing its document JSON Schema')
  }

  const cli = join(installedRoot, 'dist/typograph.js')
  const version = run(process.execPath, [cli, '--version']).trim()
  if (version !== installedPackage.version) {
    throw new Error(`CLI version ${version} does not match package ${installedPackage.version}`)
  }

  const diagram = join(consumerDirectory, 'architecture.typograph.json')
  run(process.execPath, [cli, 'new', diagram, '--title', 'Packed CLI Smoke Test'])
  run(process.execPath, [cli, 'validate', diagram])
  run(process.execPath, [cli, 'format', diagram, '--check'])

  const legacy = join(consumerDirectory, 'legacy.json')
  writeFileSync(
    legacy,
    JSON.stringify({
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Legacy fixture',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
    })
  )
  run(process.execPath, [cli, 'migrate', legacy, '--write'])
  run(process.execPath, [cli, 'validate', legacy])
  run(process.execPath, [cli, 'format', legacy, '--check'])

  const malformed = join(consumerDirectory, 'malformed.json')
  writeFileSync(malformed, '{"kind":"orchestrator.graph","snapshot":')
  const malformedBefore = readFileSync(malformed, 'utf8')
  let rejected = false
  try {
    run(process.execPath, [cli, 'migrate', malformed, '--write'])
  } catch {
    rejected = true
  }
  if (!rejected || readFileSync(malformed, 'utf8') !== malformedBefore) {
    throw new Error('Malformed migration input was not rejected without modification')
  }

  console.log(
    `Packed CLI smoke test passed (${tarballs[0]}, ${(tarballBytes / 1024).toFixed(1)} KiB)`
  )
} finally {
  rmSync(temporaryRoot, { force: true, recursive: true })
}
