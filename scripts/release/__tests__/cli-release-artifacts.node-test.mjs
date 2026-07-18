import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'

import { createCliReleaseEvidence, verifyCliReleaseDirectory } from '../cli-release-artifacts.mjs'
import { cliDependencyInventorySha256 } from '../spdx-sbom.mjs'

const source = {
  commit: 'a'.repeat(40),
  createdAt: '2026-07-01T08:00:00-04:00',
  ref: 'main',
}
const packageManifest = {
  name: '@typograph/cli',
  version: '0.1.0',
  license: 'AGPL-3.0-or-later',
  publishConfig: { access: 'public', provenance: true },
}
const tarballFile = 'typograph-cli-0.1.0.tgz'
const tarballBytes = Buffer.from('deterministic test tarball')
const inventory = [
  {
    key: '@example/alpha@1.2.3',
    name: '@example/alpha',
    version: '1.2.3',
    license: 'MIT',
    homepage: 'https://example.com/alpha',
    repository: 'https://github.com/example/alpha',
    notice: undefined,
    licenseDocuments: [],
  },
  {
    key: 'beta@4.5.6',
    name: 'beta',
    version: '4.5.6',
    license: 'MIT (from bundled license text)',
    homepage: undefined,
    repository: 'https://github.com/example/beta',
    notice: undefined,
    licenseDocuments: [],
  },
]

const temporaryDirectories = []

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true }))
  )
})

function createEvidence(overrides = {}) {
  return createCliReleaseEvidence({
    packageManifest,
    tarballFile,
    tarballBytes,
    inventory,
    source,
    ...overrides,
  })
}

async function writeEvidence(evidence) {
  const directory = await mkdtemp(join(tmpdir(), 'typograph-release-test-'))
  temporaryDirectories.push(directory)
  await Promise.all([
    writeFile(join(directory, tarballFile), tarballBytes),
    writeFile(join(directory, evidence.manifest.sbom.artifact.file), evidence.spdx),
    writeFile(join(directory, 'SHA256SUMS'), evidence.checksums),
    writeFile(
      join(directory, 'release-manifest.json'),
      `${JSON.stringify(evidence.manifest, null, 2)}\n`
    ),
  ])
  return directory
}

describe('CLI release artifact evidence', () => {
  it('is deterministic and binds the SPDX root package to the exact tarball', () => {
    const first = createEvidence()
    const second = createEvidence()
    assert.deepEqual(first, second)

    const spdx = JSON.parse(first.spdx.toString('utf8'))
    const root = spdx.packages.find(({ SPDXID }) => SPDXID === spdx.documentDescribes[0])
    assert.equal(spdx.spdxVersion, 'SPDX-2.3')
    assert.equal(spdx.creationInfo.created, '2026-07-01T12:00:00.000Z')
    assert.equal(root.name, '@typograph/cli')
    assert.equal(root.versionInfo, '0.1.0')
    assert.equal(root.checksums[0].checksumValue, first.manifest.package.artifact.sha256)
    assert.equal(first.manifest.sbom.packageCount, inventory.length)
    assert.equal(spdx.packages.find(({ name }) => name === 'beta').licenseDeclared, 'MIT')
  })

  it('verifies a complete release candidate', async () => {
    const evidence = createEvidence()
    const directory = await writeEvidence(evidence)
    const verified = await verifyCliReleaseDirectory({
      directory,
      expectedSource: source,
      releaseTag: false,
    })
    assert.deepEqual(verified, evidence.manifest)
  })

  it('accepts semantically identical artifact records with reordered keys', async () => {
    const evidence = createEvidence()
    const directory = await writeEvidence(evidence)
    const artifact = evidence.manifest.package.artifact
    const sbomArtifact = evidence.manifest.sbom.artifact
    const reorderedManifest = {
      ...evidence.manifest,
      package: {
        ...evidence.manifest.package,
        artifact: {
          sha256: artifact.sha256,
          bytes: artifact.bytes,
          mediaType: artifact.mediaType,
          file: artifact.file,
        },
      },
      sbom: {
        ...evidence.manifest.sbom,
        artifact: {
          sha256: sbomArtifact.sha256,
          bytes: sbomArtifact.bytes,
          mediaType: sbomArtifact.mediaType,
          file: sbomArtifact.file,
        },
      },
    }
    await writeFile(
      join(directory, 'release-manifest.json'),
      `${JSON.stringify(reorderedManifest, null, 2)}\n`
    )

    const verified = await verifyCliReleaseDirectory({
      directory,
      expectedSource: source,
      releaseTag: false,
    })
    assert.deepEqual(verified, reorderedManifest)
  })

  it('binds artifact-affecting inventory metadata into its identity', () => {
    const baseline = cliDependencyInventorySha256(inventory)
    const withNotice = structuredClone(inventory)
    withNotice[0].notice = 'A dedicated notice'
    const withHomepage = structuredClone(inventory)
    withHomepage[0].homepage = 'https://example.com/revised-alpha'
    const withLicenseDocument = structuredClone(inventory)
    withLicenseDocument[0].licenseDocuments = [
      { fileName: 'LICENSE', sha256: 'b'.repeat(64), text: 'license text' },
    ]

    assert.notEqual(cliDependencyInventorySha256(withNotice), baseline)
    assert.notEqual(cliDependencyInventorySha256(withHomepage), baseline)
    assert.notEqual(cliDependencyInventorySha256(withLicenseDocument), baseline)
  })

  it('rejects a tag that does not match the package version', () => {
    assert.throws(() => createEvidence({ releaseTag: 'v0.2.0' }), /Release tag must be v0\.1\.0/)
  })

  it('rejects install-time behavior in the published package', () => {
    for (const field of [
      'dependencies',
      'optionalDependencies',
      'peerDependencies',
      'bundleDependencies',
      'bundledDependencies',
    ]) {
      assert.throws(
        () => createEvidence({ packageManifest: { ...packageManifest, [field]: {} } }),
        new RegExp(`cannot contain ${field}`)
      )
    }
    assert.throws(
      () => createEvidence({ packageManifest: { ...packageManifest, scripts: {} } }),
      /cannot contain lifecycle scripts/
    )
  })

  it('rejects a source time that is not an ISO-8601 instant', () => {
    assert.throws(
      () => createEvidence({ source: { ...source, createdAt: '2026-07-01' } }),
      /must be an ISO-8601 instant/
    )
  })

  it('rejects a tampered SBOM', async () => {
    const evidence = createEvidence()
    const directory = await writeEvidence(evidence)
    await writeFile(join(directory, evidence.manifest.sbom.artifact.file), '{}\n')

    await assert.rejects(
      verifyCliReleaseDirectory({ directory, expectedSource: source, releaseTag: false }),
      /SBOM integrity check failed/
    )
  })

  it('rejects files outside the release aggregate', async () => {
    const evidence = createEvidence()
    const directory = await writeEvidence(evidence)
    await writeFile(join(directory, 'surprise.txt'), 'not part of this release\n')

    await assert.rejects(
      verifyCliReleaseDirectory({ directory, expectedSource: source, releaseTag: false }),
      /missing or unexpected files/
    )
  })
})
