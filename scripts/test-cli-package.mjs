#!/usr/bin/env node

import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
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
import { fileURLToPath, pathToFileURL } from 'node:url'

import { chromium, firefox, webkit } from '@playwright/test'

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const packageRoot = join(repositoryRoot, 'packages/cli')
const temporaryRoot = mkdtempSync(join(tmpdir(), 'typograph-cli-pack-'))
const activeServers = new Set()
const MAX_PACKED_BYTES = 6 * 1024 * 1024
const EJECT_BROWSERS = [
  { name: 'Chromium', type: chromium },
  { name: 'Firefox', type: firefox },
  { name: 'WebKit', type: webkit },
]
const CLI_RENDER_BROWSER_PATH = process.env.TYPOGRAPH_CLI_SMOKE_BROWSER ?? chromium.executablePath()

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: options.cwd ?? temporaryRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      NO_COLOR: '1',
      npm_config_cache: join(temporaryRoot, 'npm-cache'),
      ...options.env,
    },
    stdio: options.stdio ?? 'pipe',
  })
}

function runFailure(command, args, options = {}) {
  try {
    run(command, args, options)
  } catch (error) {
    return {
      stderr: String(error?.stderr ?? ''),
      stdout: String(error?.stdout ?? ''),
    }
  }
  throw new Error(`Expected ${command} ${args.join(' ')} to fail`)
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex')
}

function sha256Integrity(value) {
  return `sha256-${createHash('sha256').update(value).digest('base64')}`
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

async function assertRenderedPng(filePath, expected) {
  const bytes = readFileSync(filePath)
  assert(
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'Rendered Mermaid output is not a PNG'
  )

  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage()
    const inspected = await page.evaluate(
      async (source) => {
        const image = new Image()
        image.src = source
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Canvas 2D context unavailable')
        context.drawImage(image, 0, 0)
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
        let visiblePixels = 0
        for (let offset = 0; offset < pixels.length; offset += 4) {
          if (
            pixels[offset + 3] > 0 &&
            (pixels[offset] < 245 || pixels[offset + 1] < 245 || pixels[offset + 2] < 245)
          ) {
            visiblePixels += 1
          }
        }
        return { height: canvas.height, visiblePixels, width: canvas.width }
      },
      `data:image/png;base64,${bytes.toString('base64')}`
    )

    assert(inspected.width === expected.width, 'Rendered PNG width does not match CLI metadata')
    assert(inspected.height === expected.height, 'Rendered PNG height does not match CLI metadata')
    assert(inspected.visiblePixels > 1_000, 'Rendered Mermaid PNG appears blank')
  } finally {
    await browser.close()
  }
}

async function assertGraphFramed(page, expectedNodeCount, label) {
  await page.waitForFunction(
    ({ count }) => {
      const canvas = document.querySelector('[data-testid="graph-canvas"]')
      const nodes = [...document.querySelectorAll('.react-flow__node')]
      if (!canvas || nodes.length !== count) return false

      const frame = canvas.getBoundingClientRect()
      return nodes.every((node) => {
        const box = node.getBoundingClientRect()
        return (
          box.width > 0 &&
          box.height > 0 &&
          box.left >= frame.left - 1 &&
          box.top >= frame.top - 1 &&
          box.right <= frame.right + 1 &&
          box.bottom <= frame.bottom + 1
        )
      })
    },
    { count: expectedNodeCount }
  )
  assert(
    (await page.locator('.react-flow__node').count()) === expectedNodeCount,
    `${label} did not render every node`
  )
}

async function testEjectedViewer(
  browserName,
  browserType,
  htmlPath,
  expectedDocument,
  hostileTitle
) {
  const browser = await browserType.launch({ headless: true })
  try {
    const context = await browser.newContext({ acceptDownloads: true })
    const page = await context.newPage()
    const remoteRequests = []
    const browserErrors = []

    await page.route(/^https?:\/\//i, async (route) => {
      remoteRequests.push(route.request().url())
      await route.abort()
    })
    page.on('websocket', (socket) => remoteRequests.push(socket.url()))
    page.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text())
    })
    page.on('pageerror', (error) => browserErrors.push(error.message))

    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' })
    const canvas = page.getByTestId('graph-canvas')
    await canvas.waitFor({ state: 'visible' })
    await assertGraphFramed(page, 2, `${browserName} ejected desktop viewer`)

    assert((await canvas.getAttribute('data-node-count')) === '2', 'Ejected node count mismatch')
    assert((await canvas.getAttribute('data-edge-count')) === '1', 'Ejected edge count mismatch')
    assert(
      (await page.locator('h1').first().textContent()) === hostileTitle,
      'Ejected title was not rendered as literal text'
    )
    assert(
      (await page.evaluate(() => globalThis.__typographPwned)) === undefined,
      'Embedded document content executed as JavaScript'
    )
    assert(
      (await page.locator('.canvas-container.tron-theme').count()) === 1,
      'Tron music did not fall back to the visual-only Tron theme'
    )
    assert((await page.locator('audio').count()) === 0, 'Ejected viewer created audio controls')

    await page.locator('.react-flow__node').first().click()
    const detailsDialog = page.getByRole('dialog', { name: hostileTitle })
    await detailsDialog.waitFor({ state: 'visible' })
    await page.keyboard.press('Delete')
    assert(
      (await canvas.getAttribute('data-node-count')) === '2',
      'Ejected viewer allowed keyboard deletion'
    )
    assert(
      (await page.locator('button[aria-label="Delete node"]').count()) === 0,
      'Ejected viewer exposed node mutation controls'
    )
    assert(
      (await page.locator('button[title="Delete edge"], button[title="Edit label"]').count()) === 0,
      'Ejected viewer exposed edge mutation controls'
    )
    assert(
      (await page.locator('.react-flow__controls-interactive').count()) === 0,
      'Ejected viewer exposed the interactivity toggle'
    )
    await detailsDialog.getByRole('button', { name: 'Close' }).click()

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download Typograph JSON' }).click()
    const download = await downloadPromise
    assert(
      download.suggestedFilename().endsWith('.typograph.json'),
      'Ejected JSON download filename mismatch'
    )
    const downloadedPath = await download.path()
    assert(downloadedPath, 'Ejected JSON download did not produce a local file')
    const downloadedDocument = JSON.parse(readFileSync(downloadedPath, 'utf8'))
    assert(
      JSON.stringify(downloadedDocument) === JSON.stringify(expectedDocument),
      'Ejected JSON download differs from the bundled Typograph document'
    )

    assert(
      remoteRequests.length === 0,
      `${browserName} ejected viewer requested: ${remoteRequests.join(', ')}`
    )
    assert(
      browserErrors.length === 0,
      `${browserName} ejected viewer errors: ${browserErrors.join('; ')}`
    )

    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload({ waitUntil: 'load' })
    await canvas.waitFor({ state: 'visible' })
    await assertGraphFramed(page, 2, `${browserName} ejected mobile viewer`)
    const titleBox = await page.locator('.portable-viewer-title-group').boundingBox()
    const downloadBox = await page
      .getByRole('button', { name: 'Download Typograph JSON' })
      .boundingBox()
    assert(titleBox && downloadBox, 'Ejected mobile header did not render')
    assert(
      titleBox.x + titleBox.width <= downloadBox.x,
      'Ejected mobile title overlaps the download control'
    )
    assert(
      (await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)) ===
        true,
      'Ejected mobile viewer has horizontal overflow'
    )
    assert(
      remoteRequests.length === 0,
      `${browserName} ejected mobile viewer requested: ${remoteRequests.join(', ')}`
    )
    assert(
      browserErrors.length === 0,
      `${browserName} ejected mobile viewer errors: ${browserErrors.join('; ')}`
    )
    await context.close()
  } finally {
    await browser.close()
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
    'LICENSE',
    'README.md',
    'dist/typograph.js',
    'eject/template-manifest.json',
    'eject/viewer-template.html',
    'package.json',
    'runtime/asset-manifest.json',
    ...runtimeFiles,
    'schema/LICENSE',
    'schema/typograph-document.schema.json',
    'THIRD_PARTY_LICENSES/DEPENDENCIES.txt',
    'THIRD_PARTY_LICENSES/FONT-AWESOME.txt',
  ].sort()
  if (JSON.stringify(packedFiles) !== JSON.stringify(expectedFiles)) {
    throw new Error(`Unexpected packed files: ${packedFiles.join(', ')}`)
  }
  assert(
    readFileSync(join(repositoryRoot, 'LICENSE'), 'utf8') ===
      readFileSync(join(packageRoot, 'LICENSE'), 'utf8'),
    'Published CLI license differs from the repository license'
  )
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
  for (const entry of ['editor.html', 'mermaid-renderer.html', 'viewer.html']) {
    const html = readFileSync(join(packageRoot, 'runtime', entry), 'utf8')
    assert(!/(?:src|href)=["'](?:https?:)?\/\//i.test(html), `${entry} loads a remote asset`)
  }
  const ejectManifest = JSON.parse(
    readFileSync(join(packageRoot, 'eject/template-manifest.json'), 'utf8')
  )
  const ejectTemplate = readFileSync(join(packageRoot, 'eject/viewer-template.html'))
  assert(ejectManifest.schemaVersion === 1, 'Eject template manifest version mismatch')
  assert(
    ejectManifest.template.file === 'viewer-template.html' &&
      ejectManifest.template.bytes === ejectTemplate.byteLength &&
      ejectManifest.template.sha256 === sha256Hex(ejectTemplate),
    'Eject template manifest failed its integrity check'
  )
  const ejectTemplateSource = ejectTemplate.toString('utf8')
  for (const placeholder of [
    '__TYPOGRAPH_DOCUMENT_JSON__',
    '__TYPOGRAPH_RUNTIME_VERSION__',
    '__TYPOGRAPH_SCHEMA_VERSION__',
    '__TYPOGRAPH_SOURCE_SHA256__',
  ]) {
    assert(
      ejectTemplateSource.split(placeholder).length === 2,
      `Eject template placeholder mismatch: ${placeholder}`
    )
  }
  assert(
    ejectTemplateSource.includes("connect-src 'none'") &&
      ejectTemplateSource.includes("media-src 'none'"),
    'Eject template is missing its offline CSP'
  )
  assert(
    !/(?:src|href)=["'](?:https?:)?\/\//i.test(ejectTemplateSource),
    'Eject template loads a remote asset'
  )
  const runtimeSource = runtimeFiles
    .filter((file) => /\.(?:html|js|css)$/i.test(file))
    .map((file) => readFileSync(join(packageRoot, file), 'utf8'))
    .join('\n')
  assert(
    !runtimeSource.includes('tron_theme_audio.mp3') &&
      !ejectTemplateSource.includes('tron_theme_audio.mp3'),
    'CLI package contains the Tron audio asset'
  )
  run('pnpm', ['pack', '--pack-destination', packDirectory], { cwd: packageRoot })
  const tarballs = readdirSync(packDirectory).filter((name) => name.endsWith('.tgz'))
  if (tarballs.length !== 1)
    throw new Error(`Expected one package tarball, found ${tarballs.length}`)

  const tarball = join(packDirectory, tarballs[0])
  const tarballBytes = statSync(tarball).size
  if (tarballBytes > MAX_PACKED_BYTES) {
    throw new Error(`Packed CLI is ${(tarballBytes / 1024 / 1024).toFixed(2)} MiB; budget is 6 MiB`)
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
  assert(
    installedPackage.license === 'AGPL-3.0-or-later',
    'Published CLI license metadata mismatch'
  )
  assert(statSync(join(installedRoot, 'LICENSE')).isFile(), 'Published CLI is missing LICENSE')
  assert(
    readFileSync(join(installedRoot, 'schema/LICENSE'), 'utf8').includes(
      'Apache License\n                           Version 2.0'
    ),
    'Published document schema is missing its Apache-2.0 license'
  )
  if (!statSync(join(installedRoot, 'schema/typograph-document.schema.json')).isFile()) {
    throw new Error('Published CLI is missing its document JSON Schema')
  }

  const cli = join(installedRoot, 'dist/typograph.js')
  const version = run(process.execPath, [cli, '--version']).trim()
  if (version !== installedPackage.version) {
    throw new Error(`CLI version ${version} does not match package ${installedPackage.version}`)
  }

  const mermaidSource = join(consumerDirectory, 'request-flow.mmd')
  const mermaidPng = join(consumerDirectory, 'request-flow.png')
  writeFileSync(
    mermaidSource,
    [
      'flowchart LR',
      '  request[Incoming request] --> validate{Valid?}',
      '  validate -->|yes| queue[Job queue]',
      '  validate -->|no| reject[Actionable error]',
      '  queue --> workerA[Worker A]',
      '  queue --> workerB[Worker B]',
      '  workerA --> store[(Portable artifact)]',
      '  workerB --> store',
      '',
    ].join('\n')
  )
  const renderedMermaid = JSON.parse(
    run(process.execPath, [
      cli,
      'render',
      'mermaid',
      mermaidSource,
      '--output',
      mermaidPng,
      '--browser',
      CLI_RENDER_BROWSER_PATH,
      '--theme',
      'neutral',
      '--scale',
      '2',
      '--json',
    ])
  )
  assert(
    renderedMermaid.ok && renderedMermaid.layoutEngine === 'elk',
    'Packed CLI did not render Mermaid through ELK'
  )
  assert(
    renderedMermaid.outputFile === mermaidPng &&
      renderedMermaid.width > 100 &&
      renderedMermaid.height > 100,
    'Packed CLI returned invalid Mermaid PNG metadata'
  )
  await assertRenderedPng(mermaidPng, renderedMermaid)

  const renderedPngBefore = readFileSync(mermaidPng)
  const overwriteFailure = runFailure(process.execPath, [
    cli,
    'render',
    'mermaid',
    mermaidSource,
    '--output',
    mermaidPng,
    '--browser',
    CLI_RENDER_BROWSER_PATH,
    '--json',
  ])
  const overwriteError = JSON.parse(overwriteFailure.stdout)
  assert(
    !overwriteError.ok && overwriteError.error?.code === 'output-exists',
    'Packed CLI did not reject an existing Mermaid PNG output'
  )
  assert(
    readFileSync(mermaidPng).equals(renderedPngBefore),
    'Rejected Mermaid render changed its existing output'
  )

  const invalidMermaidSource = join(consumerDirectory, 'invalid.mmd')
  writeFileSync(invalidMermaidSource, 'flowchart LR\n  request[Unclosed node --> result\n')
  const invalidRenderFailure = runFailure(process.execPath, [
    cli,
    'render',
    'mermaid',
    invalidMermaidSource,
    '--browser',
    CLI_RENDER_BROWSER_PATH,
    '--json',
  ])
  const invalidRenderError = JSON.parse(invalidRenderFailure.stdout)
  assert(
    !invalidRenderError.ok &&
      invalidRenderError.error?.code === 'mermaid-invalid' &&
      invalidRenderError.error?.diagnostic?.sourceExcerpt,
    'Packed CLI Mermaid syntax failure is not actionable'
  )

  const diagram = join(consumerDirectory, 'architecture.typograph.json')
  run(process.execPath, [cli, 'new', diagram, '--title', 'Packed CLI Smoke Test'])
  run(process.execPath, [cli, 'validate', diagram])
  run(process.execPath, [cli, 'format', diagram, '--check'])

  const mergeBase = JSON.parse(readFileSync(diagram, 'utf8'))
  const mergeOurs = structuredClone(mergeBase)
  const mergeTheirs = structuredClone(mergeBase)
  mergeOurs.title = 'Packed CLI merge: ours'
  mergeTheirs.theme = 'pastel'
  const mergeOursFile = join(consumerDirectory, 'merge-ours.typograph.json')
  const mergeTheirsFile = join(consumerDirectory, 'merge-theirs.typograph.json')
  const mergeOutput = join(consumerDirectory, 'merge-output.typograph.json')
  writeFileSync(mergeOursFile, `${JSON.stringify(mergeOurs, null, 2)}\n`)
  writeFileSync(mergeTheirsFile, `${JSON.stringify(mergeTheirs, null, 2)}\n`)

  const diffFailure = runFailure(process.execPath, [
    cli,
    'diff',
    diagram,
    mergeOursFile,
    '--check',
    '--json',
  ])
  const diffResult = JSON.parse(diffFailure.stdout)
  assert(
    diffResult.status === 'different' &&
      diffResult.changes.some((change) => change.path === '/title'),
    'Packed CLI semantic diff did not report the title change'
  )

  const mergeResult = JSON.parse(
    run(process.execPath, [
      cli,
      'merge',
      '--base',
      diagram,
      '--ours',
      mergeOursFile,
      '--theirs',
      mergeTheirsFile,
      '--output',
      mergeOutput,
      '--json',
    ])
  )
  const mergedDocument = JSON.parse(readFileSync(mergeOutput, 'utf8'))
  assert(mergeResult.status === 'merged', 'Packed CLI semantic merge was not automatic')
  assert(
    mergedDocument.title === mergeOurs.title && mergedDocument.theme === mergeTheirs.theme,
    'Packed CLI semantic merge did not preserve independent changes'
  )

  await testViewer(cli, diagram)
  await testEditor(cli, diagram)
  run(process.execPath, [cli, 'validate', diagram])

  const hostileTitle =
    'Portable </script><script>globalThis.__typographPwned = true</script> diagram'
  const portableDocument = JSON.parse(readFileSync(diagram, 'utf8'))
  portableDocument.title = hostileTitle
  portableDocument.theme = 'tron-music'
  portableDocument.snapshot = {
    nodes: [
      {
        id: 'api',
        type: 'box',
        label: hostileTitle,
        position: { x: 0, y: 0 },
        data: { kind: '@acme/platform/service', description: 'Public API' },
      },
      {
        id: 'worker',
        type: 'box',
        label: 'Worker',
        position: { x: 280, y: 0 },
        data: { kind: '@acme/platform/service', description: 'Background worker' },
      },
    ],
    edges: [
      {
        id: 'api-worker',
        source: 'api',
        target: 'worker',
        label: 'dispatches',
        style: { animated: false, arrowDirection: 'to-target' },
      },
    ],
  }
  writeFileSync(diagram, `${JSON.stringify(portableDocument, null, 2)}\n`)
  run(process.execPath, [cli, 'format', diagram, '--write'])
  run(process.execPath, [cli, 'validate', diagram])

  const typeDirectory = join(consumerDirectory, 'types')
  mkdirSync(typeDirectory)
  const packSource = './types/platform.typograph-types.json'
  const pack = {
    kind: 'typograph.type-pack',
    schemaVersion: '1.0.0',
    id: '@acme/platform',
    version: '1.2.3',
    types: [
      {
        id: 'service',
        label: 'Platform service',
        traits: ['deployable'],
        appearance: {
          icon: 'fa-solid fa-server',
          style: { bgColor: '#e0f2fe', textColor: '#0c4a6e', shape: 'card' },
        },
      },
    ],
  }
  const packContent = `${JSON.stringify(pack, null, 2)}\n`
  const packIntegrity = sha256Integrity(packContent)
  const packFile = join(consumerDirectory, packSource)
  writeFileSync(packFile, packContent)
  writeFileSync(
    join(consumerDirectory, 'typograph.config.json'),
    `${JSON.stringify(
      {
        kind: 'typograph.config',
        schemaVersion: '1.0.0',
        typePacks: [packSource],
      },
      null,
      2
    )}\n`
  )

  const isolatedUserEnvironment = {
    APPDATA: join(temporaryRoot, 'user-data/roaming'),
    HOME: join(temporaryRoot, 'user-home'),
    LOCALAPPDATA: join(temporaryRoot, 'user-data/local'),
    USERPROFILE: join(temporaryRoot, 'user-home'),
    XDG_CONFIG_HOME: join(temporaryRoot, 'user-config'),
    XDG_DATA_HOME: join(temporaryRoot, 'user-data'),
  }
  const installedPack = JSON.parse(
    run(process.execPath, [cli, 'types', 'install', packFile, '--json'], {
      env: isolatedUserEnvironment,
    })
  )
  assert(installedPack.ok && installedPack.kind === 'type-pack', 'Packed CLI pack install failed')
  assert(
    readFileSync(installedPack.filePath, 'utf8') === packContent,
    'Packed CLI pack install changed the validated bytes'
  )

  const profileDirectory = join(consumerDirectory, 'profiles')
  mkdirSync(profileDirectory)
  const profileFile = join(profileDirectory, 'architecture.typograph-profile.json')
  const profileContent = `${JSON.stringify(
    {
      kind: 'typograph.profile',
      schemaVersion: '1.0.0',
      id: '@acme/architecture',
      version: '1.0.0',
      typePacks: ['@acme/platform'],
      suggestedPlugins: ['@acme/validator'],
    },
    null,
    2
  )}\n`
  writeFileSync(profileFile, profileContent)
  const installedProfile = JSON.parse(
    run(process.execPath, [cli, 'profiles', 'install', profileFile, '--json'], {
      env: isolatedUserEnvironment,
    })
  )
  assert(
    installedProfile.ok && installedProfile.kind === 'profile',
    'Packed CLI profile install failed'
  )
  assert(
    readFileSync(installedProfile.filePath, 'utf8') === profileContent,
    'Packed CLI profile install changed the validated bytes'
  )

  const createdLock = JSON.parse(
    run(
      process.execPath,
      [cli, 'types', 'lock', 'create', consumerDirectory, '--no-user', '--json'],
      { env: isolatedUserEnvironment }
    )
  )
  assert(
    createdLock.ok && createdLock.action === 'created' && createdLock.typePackCount === 1,
    'Packed CLI did not create the project type-system lock'
  )
  const lockfile = JSON.parse(readFileSync(join(consumerDirectory, 'typograph.lock.json'), 'utf8'))
  assert(
    lockfile.typePacks?.length === 1 &&
      lockfile.typePacks[0].version === '1.2.3' &&
      lockfile.typePacks[0].integrity === packIntegrity,
    'Packed CLI lockfile does not pin the exact project pack'
  )
  const refreshedLock = JSON.parse(
    run(
      process.execPath,
      [cli, 'types', 'lock', 'refresh', consumerDirectory, '--no-user', '--json'],
      { env: isolatedUserEnvironment }
    )
  )
  assert(
    refreshedLock.ok && refreshedLock.action === 'refreshed' && !refreshedLock.changed,
    'Packed CLI changed an already-current project lock'
  )
  const frozenResolution = JSON.parse(
    run(
      process.execPath,
      [cli, 'types', 'resolve', consumerDirectory, '--frozen-lockfile', '--no-user', '--json'],
      { env: isolatedUserEnvironment }
    )
  )
  assert(
    frozenResolution.ok && frozenResolution.types?.includes('@acme/platform/service'),
    'Packed CLI did not resolve the project through its frozen lockfile'
  )

  run(process.execPath, [cli, 'bundle', diagram, '--frozen-lockfile'])
  const bundledPath = join(consumerDirectory, 'architecture.bundled.typograph.json')
  const bundledText = readFileSync(bundledPath, 'utf8')
  const bundledDocument = JSON.parse(bundledText)
  assert(
    bundledDocument.configuration.nodeTypes.some(
      (definition) => definition.type === '@acme/platform/service'
    ),
    'Packed CLI bundle did not materialize the resolved type definition'
  )
  const [bundledDependency] = bundledDocument.typeDependencies ?? []
  assert(
    bundledDocument.typeDependencies?.length === 1 &&
      bundledDependency.id === '@acme/platform' &&
      bundledDependency.version === '1.2.3' &&
      bundledDependency.integrity === packIntegrity,
    'Packed CLI bundle did not preserve exact type-pack provenance'
  )
  assert(
    bundledDocument.extensions['@typograph/type-system']?.bundled === true,
    'Packed CLI bundle is missing its portability marker'
  )
  assert(
    JSON.parse(readFileSync(diagram, 'utf8')).configuration.nodeTypes === undefined,
    'Bundle command modified the source document'
  )

  run(process.execPath, [cli, 'eject', diagram, '--frozen-lockfile', '--strict-portable'])
  const ejectedPath = join(consumerDirectory, 'architecture.html')
  const ejectedText = readFileSync(ejectedPath, 'utf8')
  assert(!ejectedText.includes('__TYPOGRAPH_'), 'Ejected HTML contains an unresolved placeholder')
  assert(
    ejectedText.includes(`content="${sha256Hex(bundledText)}"`),
    'Ejected HTML source digest mismatch'
  )
  assert(
    ejectedText.includes("connect-src 'none'") && ejectedText.includes("media-src 'none'"),
    'Ejected HTML is missing its offline CSP'
  )

  let ejectOverwriteRejected = false
  try {
    run(process.execPath, [cli, 'eject', diagram, '--frozen-lockfile'])
  } catch {
    ejectOverwriteRejected = true
  }
  assert(ejectOverwriteRejected, 'Eject command overwrote an existing output')
  assert(readFileSync(ejectedPath, 'utf8') === ejectedText, 'Rejected eject changed its output')

  for (const browser of EJECT_BROWSERS) {
    await testEjectedViewer(browser.name, browser.type, ejectedPath, bundledDocument, hostileTitle)
  }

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
