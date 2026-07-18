import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstat, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'

import { collectCliDependencyInventory } from './cli-dependency-inventory.mjs'
import {
  SPDX_SBOM_PREDICATE_TYPE,
  cliDependencyInventorySha256,
  createCliSpdxDocument,
  verifyCliSpdxDocument,
} from './spdx-sbom.mjs'

const execFileAsync = promisify(execFile)
const cliPackageName = '@typograph/cli'
const cliLicense = 'AGPL-3.0-or-later'
const repositoryUrl = 'https://github.com/jpollard-cs/typograph'
const releaseManifestFile = 'release-manifest.json'
const checksumsFile = 'SHA256SUMS'
const stableVersionPattern = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/
const commitPattern = /^[0-9a-f]{40}$/
const refPattern = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$/
const isoInstantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function assertPlainObject(value, path) {
  assert(value !== null && typeof value === 'object' && !Array.isArray(value), `${path} is invalid`)
}

function assertExactKeys(value, expectedKeys, path) {
  assertPlainObject(value, path)
  const actualKeys = Object.keys(value).sort()
  const sortedExpectedKeys = [...expectedKeys].sort()
  assert(
    JSON.stringify(actualKeys) === JSON.stringify(sortedExpectedKeys),
    `${path} has unexpected fields`
  )
}

function assertSha256(value, path) {
  assert(typeof value === 'string' && /^[0-9a-f]{64}$/.test(value), `${path} is invalid`)
}

function normalizeCreatedAt(value) {
  assert(
    typeof value === 'string' && isoInstantPattern.test(value),
    'Source creation time must be an ISO-8601 instant'
  )
  const parsed = new Date(value)
  assert(!Number.isNaN(parsed.valueOf()), 'Source creation time must be an ISO-8601 instant')
  return parsed.toISOString()
}

function tarballFileName(packageName, version) {
  return `${packageName.replace(/^@/, '').replaceAll('/', '-')}-${version}.tgz`
}

function sbomFileName(version) {
  return `typograph-cli-${version}.spdx.json`
}

function validateSourceIdentity({ commit, createdAt, ref }) {
  assert(commitPattern.test(commit), 'Source commit must be a full lowercase Git SHA')
  assert(refPattern.test(ref) && !ref.includes('..'), 'Source ref is invalid')
  return { commit, createdAt: normalizeCreatedAt(createdAt), ref, repository: repositoryUrl }
}

function validateCliPackageIdentity(packageIdentity, releaseTag) {
  assertPlainObject(packageIdentity, 'CLI package identity')
  assert(packageIdentity.name === cliPackageName, `CLI package name must be ${cliPackageName}`)
  assert(
    stableVersionPattern.test(packageIdentity.version),
    'CLI releases require a stable SemVer version'
  )
  assert(packageIdentity.license === cliLicense, `CLI package license must be ${cliLicense}`)
  if (releaseTag !== undefined) {
    assert(
      releaseTag === `v${packageIdentity.version}`,
      `Release tag must be v${packageIdentity.version}`
    )
  }
}

function validateCliPackageManifest(manifest, releaseTag) {
  assertPlainObject(manifest, 'CLI package manifest')
  validateCliPackageIdentity(manifest, releaseTag)
  assert(manifest.private !== true, 'CLI package cannot be private')
  assert(manifest.scripts === undefined, 'Published CLI cannot contain lifecycle scripts')
  for (const field of [
    'dependencies',
    'optionalDependencies',
    'peerDependencies',
    'bundleDependencies',
    'bundledDependencies',
  ]) {
    assert(manifest[field] === undefined, `Published CLI cannot contain ${field}`)
  }
  assert(manifest.publishConfig?.access === 'public', 'CLI publish access must be public')
  assert(manifest.publishConfig?.provenance === true, 'CLI npm provenance must be enabled')
  return manifest
}

function artifactRecord({ bytes, file, mediaType }) {
  return { file, mediaType, bytes: bytes.byteLength, sha256: sha256(bytes) }
}

function artifactRecordsMatch(left, right) {
  return (
    left.file === right.file &&
    left.mediaType === right.mediaType &&
    left.bytes === right.bytes &&
    left.sha256 === right.sha256
  )
}

function releaseManifest({ packageManifest, source, tarball, sbom, inventory }) {
  return {
    schemaVersion: 1,
    package: {
      name: packageManifest.name,
      version: packageManifest.version,
      license: packageManifest.license,
      artifact: tarball,
    },
    sbom: {
      format: 'SPDX',
      specVersion: '2.3',
      predicateType: SPDX_SBOM_PREDICATE_TYPE,
      packageCount: inventory.packageCount,
      artifact: sbom,
    },
    inventory: {
      algorithm: 'SHA-256',
      sha256: inventory.sha256,
    },
    source,
    checksums: {
      algorithm: 'SHA-256',
      file: checksumsFile,
    },
  }
}

function renderChecksums(artifacts) {
  return `${[...artifacts]
    .sort((left, right) => left.file.localeCompare(right.file))
    .map(({ file, sha256: digest }) => `${digest}  ${file}`)
    .join('\n')}\n`
}

/**
 * Creates the SBOM, release manifest, and checksums for an already packed tarball.
 *
 * @param {object} input
 * @param {object} input.packageManifest
 * @param {string} input.tarballFile
 * @param {Buffer} input.tarballBytes
 * @param {import('./cli-dependency-inventory.mjs').CliDependency[]} input.inventory
 * @param {{ commit: string, createdAt: string, ref: string }} input.source
 * @param {string | undefined} input.releaseTag
 */
export function createCliReleaseEvidence({
  packageManifest,
  tarballFile,
  tarballBytes,
  inventory,
  source,
  releaseTag,
}) {
  const validatedManifest = validateCliPackageManifest(packageManifest, releaseTag)
  const validatedSource = validateSourceIdentity(source)
  const expectedTarballFile = tarballFileName(validatedManifest.name, validatedManifest.version)
  assert(tarballFile === expectedTarballFile, `Packed CLI must be named ${expectedTarballFile}`)
  assert(Buffer.isBuffer(tarballBytes) && tarballBytes.byteLength > 0, 'CLI tarball is empty')
  assert(Array.isArray(inventory) && inventory.length > 0, 'CLI dependency inventory is empty')

  const tarball = artifactRecord({
    bytes: tarballBytes,
    file: tarballFile,
    mediaType: 'application/gzip',
  })
  const inventoryIdentity = {
    packageCount: inventory.length,
    sha256: cliDependencyInventorySha256(inventory),
  }
  const spdxDocument = createCliSpdxDocument({
    packageManifest: validatedManifest,
    tarball,
    inventory,
    source: validatedSource,
  })
  const spdxBytes = Buffer.from(`${JSON.stringify(spdxDocument, null, 2)}\n`)
  const sbom = artifactRecord({
    bytes: spdxBytes,
    file: sbomFileName(validatedManifest.version),
    mediaType: 'application/spdx+json',
  })
  const manifest = releaseManifest({
    packageManifest: validatedManifest,
    source: validatedSource,
    tarball,
    sbom,
    inventory: inventoryIdentity,
  })

  return {
    checksums: renderChecksums([tarball, sbom]),
    manifest,
    spdx: spdxBytes,
  }
}

async function assertOutputDoesNotExist(outputDirectory) {
  try {
    await lstat(outputDirectory)
  } catch (error) {
    if (error?.code === 'ENOENT') return
    throw error
  }
  throw new Error(`Release output already exists: ${outputDirectory}`)
}

async function packCli({ packageRoot, destination }) {
  await execFileAsync('pnpm', ['pack', '--pack-destination', destination], {
    cwd: packageRoot,
    env: { ...process.env, NO_COLOR: '1' },
    maxBuffer: 1024 * 1024,
  })
  const tarballs = (await readdir(destination)).filter((file) => file.endsWith('.tgz'))
  assert(tarballs.length === 1, `Expected one CLI tarball, found ${tarballs.length}`)
  return tarballs[0]
}

/**
 * Packages the CLI and atomically creates a complete release-candidate directory.
 *
 * @param {object} input
 * @param {string} input.repositoryRoot
 * @param {string} input.outputDirectory
 * @param {{ commit: string, createdAt: string, ref: string }} input.source
 * @param {boolean} input.releaseTag
 */
export async function prepareCliRelease({ repositoryRoot, outputDirectory, source, releaseTag }) {
  const absoluteRepositoryRoot = resolve(repositoryRoot)
  const absoluteOutputDirectory = resolve(outputDirectory)
  const packageRoot = join(absoluteRepositoryRoot, 'packages', 'cli')
  const packageManifest = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'))
  const expectedReleaseTag = releaseTag ? source.ref : undefined
  validateCliPackageManifest(packageManifest, expectedReleaseTag)
  validateSourceIdentity(source)
  await assertOutputDoesNotExist(absoluteOutputDirectory)

  const temporaryDirectory = await mkdtemp(
    join(dirname(absoluteOutputDirectory), '.typograph-cli-release-')
  )
  try {
    const tarballFile = await packCli({ packageRoot, destination: temporaryDirectory })
    const tarballBytes = await readFile(join(temporaryDirectory, tarballFile))
    const inventory = await collectCliDependencyInventory({
      repositoryRoot: absoluteRepositoryRoot,
    })
    const evidence = createCliReleaseEvidence({
      packageManifest,
      tarballFile,
      tarballBytes,
      inventory,
      source,
      releaseTag: expectedReleaseTag,
    })
    await Promise.all([
      writeFile(join(temporaryDirectory, sbomFileName(packageManifest.version)), evidence.spdx),
      writeFile(join(temporaryDirectory, checksumsFile), evidence.checksums, 'utf8'),
      writeFile(
        join(temporaryDirectory, releaseManifestFile),
        `${JSON.stringify(evidence.manifest, null, 2)}\n`,
        'utf8'
      ),
    ])
    await verifyCliReleaseDirectory({
      directory: temporaryDirectory,
      expectedSource: source,
      releaseTag,
    })
    await rename(temporaryDirectory, absoluteOutputDirectory)
    return evidence.manifest
  } catch (error) {
    await rm(temporaryDirectory, { force: true, recursive: true })
    throw error
  }
}

function validateArtifactRecord(value, path) {
  assertExactKeys(value, ['bytes', 'file', 'mediaType', 'sha256'], path)
  assert(Number.isSafeInteger(value.bytes) && value.bytes > 0, `${path}.bytes is invalid`)
  assert(typeof value.file === 'string' && value.file.length > 0, `${path}.file is invalid`)
  assert(
    typeof value.mediaType === 'string' && value.mediaType.length > 0,
    `${path}.mediaType is invalid`
  )
  assertSha256(value.sha256, `${path}.sha256`)
}

function validateReleaseManifest(value, expectedSource, releaseTag) {
  assertExactKeys(
    value,
    ['checksums', 'inventory', 'package', 'sbom', 'schemaVersion', 'source'],
    'Release manifest'
  )
  assert(value.schemaVersion === 1, 'Release manifest schema version is unsupported')

  assertExactKeys(value.package, ['artifact', 'license', 'name', 'version'], 'Release package')
  validateCliPackageIdentity(value.package, releaseTag ? expectedSource.ref : undefined)
  validateArtifactRecord(value.package.artifact, 'Release package artifact')
  assert(
    value.package.artifact.file === tarballFileName(value.package.name, value.package.version),
    'Release tarball filename is invalid'
  )
  assert(
    value.package.artifact.mediaType === 'application/gzip',
    'Release tarball media type is invalid'
  )

  assertExactKeys(
    value.sbom,
    ['artifact', 'format', 'packageCount', 'predicateType', 'specVersion'],
    'Release SBOM'
  )
  assert(
    value.sbom.format === 'SPDX' &&
      value.sbom.specVersion === '2.3' &&
      value.sbom.predicateType === SPDX_SBOM_PREDICATE_TYPE,
    'Release SBOM metadata is invalid'
  )
  assert(
    Number.isSafeInteger(value.sbom.packageCount) && value.sbom.packageCount > 0,
    'Release SBOM package count is invalid'
  )
  validateArtifactRecord(value.sbom.artifact, 'Release SBOM artifact')
  assert(
    value.sbom.artifact.file === sbomFileName(value.package.version),
    'Release SBOM filename is invalid'
  )
  assert(
    value.sbom.artifact.mediaType === 'application/spdx+json',
    'Release SBOM media type is invalid'
  )

  assertExactKeys(value.inventory, ['algorithm', 'sha256'], 'Release inventory')
  assert(value.inventory.algorithm === 'SHA-256', 'Release inventory algorithm is invalid')
  assertSha256(value.inventory.sha256, 'Release inventory digest')

  assertExactKeys(value.source, ['commit', 'createdAt', 'ref', 'repository'], 'Release source')
  const validatedSource = validateSourceIdentity(value.source)
  assert(value.source.repository === repositoryUrl, 'Release source repository is invalid')
  const normalizedExpectedSource = validateSourceIdentity(expectedSource)
  assert(
    validatedSource.commit === normalizedExpectedSource.commit &&
      validatedSource.ref === normalizedExpectedSource.ref &&
      validatedSource.createdAt === normalizedExpectedSource.createdAt,
    'Release source does not match the expected Git identity'
  )

  assertExactKeys(value.checksums, ['algorithm', 'file'], 'Release checksums')
  assert(
    value.checksums.algorithm === 'SHA-256' && value.checksums.file === checksumsFile,
    'Release checksum metadata is invalid'
  )
  return value
}

async function readRegularReleaseFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  assert(
    entries.every((entry) => entry.isFile()),
    'Release candidate must contain only regular files'
  )
  return entries.map(({ name }) => name).sort()
}

/**
 * Verifies a prepared release directory without modifying it.
 *
 * @param {object} input
 * @param {string} input.directory
 * @param {{ commit: string, createdAt: string, ref: string }} input.expectedSource
 * @param {boolean} input.releaseTag
 */
export async function verifyCliReleaseDirectory({ directory, expectedSource, releaseTag }) {
  const absoluteDirectory = resolve(directory)
  const files = await readRegularReleaseFiles(absoluteDirectory)
  assert(files.includes(releaseManifestFile), `Release candidate is missing ${releaseManifestFile}`)

  const manifest = validateReleaseManifest(
    JSON.parse(await readFile(join(absoluteDirectory, releaseManifestFile), 'utf8')),
    expectedSource,
    releaseTag
  )
  const expectedFiles = [
    checksumsFile,
    releaseManifestFile,
    manifest.package.artifact.file,
    manifest.sbom.artifact.file,
  ].sort()
  assert(
    JSON.stringify(files) === JSON.stringify(expectedFiles),
    'Release candidate contains missing or unexpected files'
  )

  const [tarballBytes, sbomBytes, checksumBytes] = await Promise.all([
    readFile(join(absoluteDirectory, manifest.package.artifact.file)),
    readFile(join(absoluteDirectory, manifest.sbom.artifact.file)),
    readFile(join(absoluteDirectory, checksumsFile)),
  ])
  const actualTarball = artifactRecord({
    bytes: tarballBytes,
    file: manifest.package.artifact.file,
    mediaType: manifest.package.artifact.mediaType,
  })
  const actualSbom = artifactRecord({
    bytes: sbomBytes,
    file: manifest.sbom.artifact.file,
    mediaType: manifest.sbom.artifact.mediaType,
  })
  assert(
    artifactRecordsMatch(actualTarball, manifest.package.artifact),
    'Release tarball integrity check failed'
  )
  assert(
    artifactRecordsMatch(actualSbom, manifest.sbom.artifact),
    'Release SBOM integrity check failed'
  )
  assert(
    checksumBytes.toString('utf8') === renderChecksums([actualTarball, actualSbom]),
    'Release checksum file is invalid'
  )

  verifyCliSpdxDocument({
    document: JSON.parse(sbomBytes.toString('utf8')),
    packageIdentity: { name: manifest.package.name, version: manifest.package.version },
    tarball: actualTarball,
    source: manifest.source,
    inventory: {
      packageCount: manifest.sbom.packageCount,
      sha256: manifest.inventory.sha256,
    },
  })

  return manifest
}
