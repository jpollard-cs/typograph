#!/usr/bin/env node

import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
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
const activeServers = new Set()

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

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

async function startCliServer(cli, args, expectedMode) {
  const child = spawn(process.execPath, [cli, ...args, '--no-open'], {
    cwd: temporaryRoot,
    env: { ...process.env, NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  activeServers.add(child)

  let stdout = ''
  let stderr = ''
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk) => {
    stderr += chunk
  })

  return await new Promise((resolveServer, rejectServer) => {
    const timer = setTimeout(() => {
      rejectServer(new Error(`Timed out waiting for CLI ${expectedMode}: ${stderr || stdout}`))
    }, 15_000)
    const fail = (error) => {
      clearTimeout(timer)
      rejectServer(error)
    }
    const handleExit = (code, signal) => {
      fail(
        new Error(
          `CLI ${expectedMode} exited before serving (code=${code}, signal=${signal}): ${stderr || stdout}`
        )
      )
    }
    const handleData = (chunk) => {
      stdout += chunk
      const match = stdout.match(/Typograph (editor|viewer): (http:\/\/[^\s]+)/)
      if (!match) return
      if (match[1] !== expectedMode) {
        fail(new Error(`Expected ${expectedMode}, got ${match[1]}`))
        return
      }
      clearTimeout(timer)
      child.off('error', fail)
      child.off('exit', handleExit)
      child.stdout.off('data', handleData)
      resolveServer({ child, url: match[2] })
    }

    child.once('error', fail)
    child.once('exit', handleExit)
    child.stdout.on('data', handleData)
  })
}

async function stopCliServer(child) {
  activeServers.delete(child)
  if (child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([
    once(child, 'exit'),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('CLI server did not stop after SIGTERM')), 5_000)
    ),
  ])
}

function sessionFromUrl(rawUrl) {
  const url = new URL(rawUrl)
  const token = new URLSearchParams(url.hash.slice(1)).get('token')
  assert(token, 'CLI server URL did not contain a session token')
  return { origin: url.origin, token }
}

async function testViewer(cli, diagram) {
  const { child, url } = await startCliServer(cli, ['view', diagram], 'viewer')
  try {
    const { origin, token } = sessionFromUrl(url)
    const rootResponse = await fetch(url)
    assert(rootResponse.ok, `Viewer root returned HTTP ${rootResponse.status}`)
    assert(
      rootResponse.headers.get('content-security-policy')?.includes("media-src 'none'"),
      'Viewer response is missing the restrictive media CSP'
    )

    const documentResponse = await fetch(`${origin}/api/document`, {
      headers: { 'X-Typograph-Session': token },
    })
    assert(documentResponse.ok, `Viewer document returned HTTP ${documentResponse.status}`)
    assert(documentResponse.headers.get('x-typograph-mode') === 'viewer', 'Viewer mode mismatch')

    const writeResponse = await fetch(`${origin}/api/document`, {
      body: await documentResponse.text(),
      headers: {
        'Content-Type': 'application/json',
        'If-Match': documentResponse.headers.get('etag'),
        Origin: origin,
        'X-Typograph-Session': token,
      },
      method: 'PUT',
    })
    assert(
      writeResponse.status === 404,
      `Viewer exposed a write endpoint (${writeResponse.status})`
    )
  } finally {
    await stopCliServer(child)
  }
}

async function testEditor(cli, diagram) {
  const { child, url } = await startCliServer(cli, ['open', diagram], 'editor')
  try {
    const { origin, token } = sessionFromUrl(url)
    const documentResponse = await fetch(`${origin}/api/document`, {
      headers: { 'X-Typograph-Session': token },
    })
    assert(documentResponse.ok, `Editor document returned HTTP ${documentResponse.status}`)
    assert(documentResponse.headers.get('x-typograph-mode') === 'editor', 'Editor mode mismatch')

    const document = await documentResponse.json()
    document.title = 'Saved by packed CLI'
    const writeResponse = await fetch(`${origin}/api/document`, {
      body: `${JSON.stringify(document)}\n`,
      headers: {
        'Content-Type': 'application/json',
        'If-Match': documentResponse.headers.get('etag'),
        Origin: origin,
        'X-Typograph-Session': token,
      },
      method: 'PUT',
    })
    assert(writeResponse.status === 204, `Editor save returned HTTP ${writeResponse.status}`)
    assert(
      JSON.parse(readFileSync(diagram, 'utf8')).title === 'Saved by packed CLI',
      'Editor save did not atomically update the selected document'
    )
  } finally {
    await stopCliServer(child)
  }
}

try {
  const packDirectory = join(temporaryRoot, 'pack')
  mkdirSync(packDirectory)
  const dryRun = JSON.parse(run('pnpm', ['pack', '--dry-run', '--json'], { cwd: packageRoot }))
  const packedFiles = dryRun.files.map((file) => file.path).sort()
  const runtimeManifest = JSON.parse(
    readFileSync(join(packageRoot, 'runtime/asset-manifest.json'), 'utf8')
  )
  const runtimeFiles = Object.keys(runtimeManifest.files).map((file) => `runtime/${file}`)
  const expectedFiles = [
    'README.md',
    'dist/typograph.js',
    'package.json',
    'runtime/asset-manifest.json',
    ...runtimeFiles,
    'schema/typograph-document.schema.json',
    'THIRD_PARTY_LICENSES/DEPENDENCIES.txt',
    'THIRD_PARTY_LICENSES/FONT-AWESOME.txt',
  ].sort()
  if (JSON.stringify(packedFiles) !== JSON.stringify(expectedFiles)) {
    throw new Error(`Unexpected packed files: ${packedFiles.join(', ')}`)
  }
  const dependencyNotices = readFileSync(
    join(packageRoot, 'THIRD_PARTY_LICENSES/DEPENDENCIES.txt'),
    'utf8'
  )
  for (const dependency of ['commander@', 'mermaid@', 'react@', '@xyflow/react@', 'zod@']) {
    assert(dependencyNotices.includes(dependency), `Third-party notices do not cover ${dependency}`)
  }
  for (const file of runtimeFiles) {
    assert(!/\.(?:map|mp3|ogg|wav)$/i.test(file), `Forbidden runtime artifact: ${file}`)
  }
  for (const entry of ['editor.html', 'viewer.html']) {
    const html = readFileSync(join(packageRoot, 'runtime', entry), 'utf8')
    assert(!/(?:src|href)=["'](?:https?:)?\/\//i.test(html), `${entry} loads a remote asset`)
  }
  const runtimeSource = runtimeFiles
    .filter((file) => /\.(?:html|js|css)$/i.test(file))
    .map((file) => readFileSync(join(packageRoot, file), 'utf8'))
    .join('\n')
  assert(
    !runtimeSource.includes('tron_theme_audio.mp3'),
    'CLI runtime contains the Tron audio asset'
  )
  run('pnpm', ['pack', '--pack-destination', packDirectory], { cwd: packageRoot })
  const tarballs = readdirSync(packDirectory).filter((name) => name.endsWith('.tgz'))
  if (tarballs.length !== 1)
    throw new Error(`Expected one package tarball, found ${tarballs.length}`)

  const tarball = join(packDirectory, tarballs[0])
  const tarballBytes = statSync(tarball).size
  if (tarballBytes > 5 * 1024 * 1024) {
    throw new Error('Packed CLI exceeds the 5 MiB compressed size budget')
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

  await testViewer(cli, diagram)
  await testEditor(cli, diagram)
  run(process.execPath, [cli, 'validate', diagram])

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
  for (const child of activeServers) {
    try {
      await stopCliServer(child)
    } catch {
      child.kill('SIGKILL')
    }
  }
  rmSync(temporaryRoot, { force: true, recursive: true })
}
