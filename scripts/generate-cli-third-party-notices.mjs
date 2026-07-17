import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const rootManifestPath = join(repositoryRoot, 'package.json')
const outputPath = join(
  repositoryRoot,
  'packages',
  'cli',
  'THIRD_PARTY_LICENSES',
  'DEPENDENCIES.txt'
)
const dedicatedNotices = new Map([
  ['@fortawesome/fontawesome-free', 'See FONT-AWESOME.txt in this directory.'],
])
const additionalBundledRoots = ['commander']
const reviewedLicenseExpressions = new Set([
  '(CC-BY-4.0 AND OFL-1.1 AND MIT)',
  '(MPL-2.0 OR Apache-2.0)',
  '0BSD',
  'Apache-2.0',
  'BSD-3-Clause',
  'EPL-2.0',
  'ISC',
  'MIT',
  'MIT (from bundled license text)',
  'Unlicense',
])
const licenseFilePattern = /^(?:licen[cs]e|copying|notice)(?:[._-].*)?$/i
const maxPackages = 2048
const maxLicenseBytes = 1024 * 1024

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'))
}

function repositoryUrl(manifest) {
  const repository =
    typeof manifest.repository === 'string' ? manifest.repository : manifest.repository?.url
  return typeof repository === 'string'
    ? repository.replace(/^git\+/, '').replace(/\.git$/, '')
    : undefined
}

function licenseExpression(manifest, documents) {
  if (typeof manifest.license === 'string') return manifest.license
  if (manifest.license !== undefined) return JSON.stringify(manifest.license)
  if (Array.isArray(manifest.licenses)) return JSON.stringify(manifest.licenses)
  if (documents.some(({ text }) => /^(?:The )?MIT License\b/i.test(text))) {
    return 'MIT (from bundled license text)'
  }
  return 'UNKNOWN'
}

async function findOwningManifest(resolvedEntry, requestedName) {
  let current = dirname(resolvedEntry)
  while (current !== dirname(current)) {
    const candidate = join(current, 'package.json')
    try {
      const manifest = await readJson(candidate)
      if (manifest.name === requestedName) return { manifest, manifestPath: candidate }
    } catch {
      // Continue walking to the package root.
    }
    current = dirname(current)
  }
  throw new Error(`Unable to locate package.json for ${requestedName}`)
}

async function resolvePackage(requestedName, fromManifestPath) {
  const require = createRequire(fromManifestPath)
  for (const searchPath of require.resolve.paths(requestedName) ?? []) {
    const manifestPath = join(searchPath, ...requestedName.split('/'), 'package.json')
    try {
      const canonicalManifestPath = await realpath(manifestPath)
      const manifest = await readJson(canonicalManifestPath)
      if (manifest.name === requestedName) {
        return { manifest, manifestPath: canonicalManifestPath }
      }
    } catch {
      // Try the next Node resolution root.
    }
  }
  try {
    const manifestPath = await realpath(require.resolve(`${requestedName}/package.json`))
    return { manifest: await readJson(manifestPath), manifestPath }
  } catch (manifestError) {
    try {
      return await findOwningManifest(await realpath(require.resolve(requestedName)), requestedName)
    } catch (entryError) {
      throw new Error(
        `Unable to resolve ${requestedName} from ${fromManifestPath}: ${
          entryError instanceof Error ? entryError.message : String(entryError)
        }`,
        { cause: manifestError }
      )
    }
  }
}

function packageRequirements(manifest) {
  const optional = new Set(Object.keys(manifest.optionalDependencies ?? {}))
  const requirements = new Map()
  for (const name of Object.keys(manifest.dependencies ?? {})) {
    requirements.set(name, { name, optional: optional.has(name) })
  }
  for (const name of optional) requirements.set(name, { name, optional: true })
  for (const [name, metadata] of Object.entries(manifest.peerDependenciesMeta ?? {})) {
    if (metadata?.optional) optional.add(name)
  }
  for (const name of Object.keys(manifest.peerDependencies ?? {})) {
    requirements.set(name, { name, optional: optional.has(name) })
  }
  return [...requirements.values()].sort((left, right) => left.name.localeCompare(right.name))
}

async function collectPackages() {
  const rootManifest = await readJson(rootManifestPath)
  const roots = [...Object.keys(rootManifest.dependencies ?? {}), ...additionalBundledRoots].sort()
  const queue = roots.map((name) => ({ fromManifestPath: rootManifestPath, name, optional: false }))
  const packages = new Map()

  while (queue.length > 0) {
    const requirement = queue.shift()
    let resolvedPackage
    try {
      resolvedPackage = await resolvePackage(requirement.name, requirement.fromManifestPath)
    } catch (error) {
      if (requirement.optional) continue
      throw error
    }

    const { manifest, manifestPath } = resolvedPackage
    const key = `${manifest.name}@${manifest.version}`
    if (packages.has(key)) continue
    if (packages.size >= maxPackages) {
      throw new Error(`Dependency traversal exceeded ${maxPackages} packages`)
    }

    packages.set(key, { key, manifest, manifestPath })
    for (const dependency of packageRequirements(manifest)) {
      queue.push({ ...dependency, fromManifestPath: manifestPath })
    }
  }

  return [...packages.values()].sort((left, right) => left.key.localeCompare(right.key))
}

async function readLicenseDocuments(packageInfo) {
  if (dedicatedNotices.has(packageInfo.manifest.name)) return []
  const packageRoot = dirname(packageInfo.manifestPath)
  const entries = await readdir(packageRoot, { withFileTypes: true })
  const documents = []
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    if (!entry.isFile() || !licenseFilePattern.test(entry.name)) continue
    const bytes = await readFile(join(packageRoot, entry.name))
    if (bytes.byteLength > maxLicenseBytes || bytes.includes(0)) {
      throw new Error(`Unsupported license file for ${packageInfo.key}: ${entry.name}`)
    }
    const text = bytes
      .toString('utf8')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .trim()
    documents.push({ fileName: entry.name, text })
  }
  return documents
}

function renderNotices(packages, documentsByDigest) {
  const lines = [
    'TYPOGRAPH CLI THIRD-PARTY SOFTWARE NOTICES',
    '',
    'This file is generated by scripts/generate-cli-third-party-notices.mjs.',
    'It covers the production dependency closure plus dependencies bundled directly',
    'into the dependency-free CLI executable. Do not edit it by hand.',
    'Source code is available from the versioned package repositories listed below.',
    '',
    'PACKAGE INVENTORY',
    '',
  ]

  for (const packageInfo of packages) {
    const notice = dedicatedNotices.get(packageInfo.manifest.name)
    const details = [
      packageInfo.key,
      `license: ${packageInfo.license}`,
      repositoryUrl(packageInfo.manifest),
      notice,
    ].filter(Boolean)
    lines.push(`- ${details.join(' | ')}`)
  }

  lines.push('', 'LICENSE AND NOTICE TEXTS', '')
  for (const document of [...documentsByDigest.values()].sort((left, right) => {
    return left.packages.join(', ').localeCompare(right.packages.join(', '))
  })) {
    lines.push('='.repeat(80))
    lines.push(`Packages: ${document.packages.join(', ')}`)
    lines.push(`Source file(s): ${[...document.fileNames].sort().join(', ')}`)
    lines.push('='.repeat(80), '', document.text, '')
  }

  return `${lines.join('\n').trimEnd()}\n`
}

async function generateNotices() {
  const packages = await collectPackages()
  const documentsByDigest = new Map()
  for (const packageInfo of packages) {
    const documents = await readLicenseDocuments(packageInfo)
    packageInfo.license = licenseExpression(packageInfo.manifest, documents)
    if (!reviewedLicenseExpressions.has(packageInfo.license)) {
      throw new Error(`${packageInfo.key} has unreviewed license '${packageInfo.license}'`)
    }
    for (const document of documents) {
      const digest = createHash('sha256').update(document.text).digest('hex')
      const existing = documentsByDigest.get(digest)
      if (existing) {
        existing.packages.push(packageInfo.key)
        existing.fileNames.add(document.fileName)
      } else {
        documentsByDigest.set(digest, {
          fileNames: new Set([document.fileName]),
          packages: [packageInfo.key],
          text: document.text,
        })
      }
    }
  }
  return { content: renderNotices(packages, documentsByDigest), packageCount: packages.length }
}

const { content, packageCount } = await generateNotices()
if (process.argv.includes('--check')) {
  const current = await readFile(outputPath, 'utf8').catch(() => '')
  if (current !== content) {
    throw new Error('CLI third-party notices are stale; run pnpm run licenses:cli')
  }
  console.log(`CLI third-party notices are current (${packageCount} packages)`)
} else {
  await writeFile(outputPath, content, 'utf8')
  console.log(`Wrote CLI third-party notices for ${packageCount} packages`)
}
