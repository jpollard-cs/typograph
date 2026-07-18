import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFile, readdir, realpath } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const additionalBundledRoots = ['commander']
const dedicatedNotices = new Map([
  ['@fortawesome/fontawesome-free', 'See FONT-AWESOME.txt in this directory.'],
])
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

/** @typedef {{ fileName: string, sha256: string, text: string }} LicenseDocument */

/**
 * @typedef {object} CliDependency
 * @property {string} key
 * @property {string} name
 * @property {string} version
 * @property {string} license
 * @property {string | undefined} homepage
 * @property {string | undefined} repository
 * @property {string | undefined} notice
 * @property {LicenseDocument[]} licenseDocuments
 */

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

async function collectPackageManifests(rootManifestPath) {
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
    documents.push({
      fileName: entry.name,
      sha256: createHash('sha256').update(text).digest('hex'),
      text,
    })
  }

  return documents
}

/**
 * Returns the reviewed dependency closure bundled into the dependency-free CLI.
 * The license notice generator and release SBOM intentionally share this source.
 *
 * @param {{ repositoryRoot: string }} input
 * @returns {Promise<CliDependency[]>}
 */
export async function collectCliDependencyInventory({ repositoryRoot }) {
  const packageManifests = await collectPackageManifests(join(repositoryRoot, 'package.json'))
  const inventory = []

  for (const packageInfo of packageManifests) {
    const licenseDocuments = await readLicenseDocuments(packageInfo)
    const license = licenseExpression(packageInfo.manifest, licenseDocuments)
    if (!reviewedLicenseExpressions.has(license)) {
      throw new Error(`${packageInfo.key} has unreviewed license '${license}'`)
    }
    inventory.push({
      key: packageInfo.key,
      name: packageInfo.manifest.name,
      version: packageInfo.manifest.version,
      license,
      homepage:
        typeof packageInfo.manifest.homepage === 'string'
          ? packageInfo.manifest.homepage
          : undefined,
      repository: repositoryUrl(packageInfo.manifest),
      notice: dedicatedNotices.get(packageInfo.manifest.name),
      licenseDocuments,
    })
  }

  return inventory
}
