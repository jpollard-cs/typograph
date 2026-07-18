import { createHash } from 'node:crypto'

export const SPDX_SBOM_PREDICATE_TYPE = 'https://spdx.dev/Document/v2.3'

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function normalizeLicense(license) {
  return license === 'MIT (from bundled license text)' ? 'MIT' : license
}

function packageUrl(name, version) {
  const encodedName = name
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `pkg:npm/${encodedName}@${encodeURIComponent(version)}`
}

function packageSpdxId(key) {
  return `SPDXRef-Package-${sha256(key).slice(0, 24)}`
}

function externalReferences(name, version) {
  return [
    {
      referenceCategory: 'PACKAGE-MANAGER',
      referenceLocator: packageUrl(name, version),
      referenceType: 'purl',
    },
  ]
}

function dependencyPackage(dependency) {
  const license = normalizeLicense(dependency.license)
  const packageData = {
    SPDXID: packageSpdxId(dependency.key),
    name: dependency.name,
    versionInfo: dependency.version,
    downloadLocation: 'NOASSERTION',
    filesAnalyzed: false,
    licenseConcluded: license,
    licenseDeclared: license,
    copyrightText: 'NOASSERTION',
    primaryPackagePurpose: 'LIBRARY',
    externalRefs: externalReferences(dependency.name, dependency.version),
  }
  if (dependency.homepage ?? dependency.repository) {
    packageData.homepage = dependency.homepage ?? dependency.repository
  }
  if (dependency.license !== license) {
    packageData.licenseComments = 'License inferred from the bundled license text.'
  }
  return packageData
}

/**
 * @param {import('./cli-dependency-inventory.mjs').CliDependency[]} inventory
 */
export function cliDependencyInventorySha256(inventory) {
  const normalizedInventory = inventory
    .map(({ homepage, key, license, licenseDocuments, name, notice, repository, version }) => ({
      homepage: homepage ?? null,
      key,
      license: normalizeLicense(license),
      licenseDocuments: licenseDocuments.map(({ fileName, sha256: digest }) => ({
        fileName,
        sha256: digest,
      })),
      name,
      notice: notice ?? null,
      repository: repository ?? null,
      version,
    }))
    .sort((left, right) => left.key.localeCompare(right.key))
  return sha256(`${JSON.stringify(normalizedInventory)}\n`)
}

/**
 * Builds a deterministic SPDX 2.3 document for one exact CLI tarball.
 *
 * @param {object} input
 * @param {object} input.packageManifest
 * @param {{ bytes: number, file: string, sha256: string }} input.tarball
 * @param {import('./cli-dependency-inventory.mjs').CliDependency[]} input.inventory
 * @param {{ commit: string, createdAt: string, repository: string }} input.source
 */
export function createCliSpdxDocument({ packageManifest, tarball, inventory, source }) {
  const rootSpdxId = 'SPDXRef-Package-TypographCLI'
  const inventorySha256 = cliDependencyInventorySha256(inventory)
  const dependencyPackages = inventory.map(dependencyPackage)
  const dependencyIds = new Set(dependencyPackages.map(({ SPDXID }) => SPDXID))
  if (dependencyIds.size !== dependencyPackages.length || dependencyIds.has(rootSpdxId)) {
    throw new Error('SPDX package identifiers must be unique')
  }

  const rootPackage = {
    SPDXID: rootSpdxId,
    name: packageManifest.name,
    versionInfo: packageManifest.version,
    packageFileName: tarball.file,
    downloadLocation: 'NOASSERTION',
    filesAnalyzed: false,
    checksums: [{ algorithm: 'SHA256', checksumValue: tarball.sha256 }],
    licenseConcluded: packageManifest.license,
    licenseDeclared: packageManifest.license,
    copyrightText: 'NOASSERTION',
    primaryPackagePurpose: 'APPLICATION',
    externalRefs: externalReferences(packageManifest.name, packageManifest.version),
    sourceInfo: `Built from ${source.repository} at commit ${source.commit}.`,
  }

  const relationships = [
    {
      spdxElementId: 'SPDXRef-DOCUMENT',
      relationshipType: 'DESCRIBES',
      relatedSpdxElement: rootSpdxId,
    },
    ...dependencyPackages.map(({ SPDXID }) => ({
      spdxElementId: rootSpdxId,
      relationshipType: 'CONTAINS',
      relatedSpdxElement: SPDXID,
    })),
  ]

  return {
    spdxVersion: 'SPDX-2.3',
    dataLicense: 'CC0-1.0',
    SPDXID: 'SPDXRef-DOCUMENT',
    name: `${packageManifest.name}-${packageManifest.version}`,
    documentNamespace: `${source.repository}/sbom/cli/${packageManifest.version}/${source.commit}/${tarball.sha256}/${inventorySha256}`,
    creationInfo: {
      created: source.createdAt,
      creators: ['Tool: typograph-release-artifacts-1'],
      comment: `Dependency inventory SHA-256: ${inventorySha256}`,
    },
    documentDescribes: [rootSpdxId],
    packages: [rootPackage, ...dependencyPackages],
    relationships,
  }
}

/**
 * Verifies the release-specific invariants expected from the generated SPDX document.
 *
 * @param {object} input
 * @param {object} input.document
 * @param {{ name: string, version: string }} input.packageIdentity
 * @param {{ file: string, sha256: string }} input.tarball
 * @param {{ commit: string, createdAt: string, repository: string }} input.source
 * @param {{ packageCount: number, sha256: string }} input.inventory
 */
export function verifyCliSpdxDocument({ document, packageIdentity, tarball, source, inventory }) {
  if (
    document?.spdxVersion !== 'SPDX-2.3' ||
    document.dataLicense !== 'CC0-1.0' ||
    document.SPDXID !== 'SPDXRef-DOCUMENT'
  ) {
    throw new Error('SBOM is not an SPDX 2.3 JSON document')
  }
  if (
    document.creationInfo?.created !== source.createdAt ||
    !document.documentNamespace?.includes(`/${source.commit}/${tarball.sha256}/`) ||
    !document.documentNamespace.endsWith(`/${inventory.sha256}`)
  ) {
    throw new Error('SBOM source identity does not match the release manifest')
  }
  if (
    !Array.isArray(document.packages) ||
    document.packages.length !== inventory.packageCount + 1
  ) {
    throw new Error('SBOM package count does not match the release manifest')
  }

  const ids = new Set()
  for (const packageData of document.packages) {
    if (
      typeof packageData.SPDXID !== 'string' ||
      ids.has(packageData.SPDXID) ||
      packageData.filesAnalyzed !== false ||
      typeof packageData.licenseDeclared !== 'string' ||
      packageData.licenseDeclared === 'NOASSERTION'
    ) {
      throw new Error('SBOM contains an invalid package record')
    }
    ids.add(packageData.SPDXID)
  }

  const [rootSpdxId] = document.documentDescribes ?? []
  if (!rootSpdxId || document.documentDescribes.length !== 1) {
    throw new Error('SBOM must describe exactly one release package')
  }
  const rootPackage = document.packages.find(({ SPDXID }) => SPDXID === rootSpdxId)
  const rootChecksum = rootPackage?.checksums?.find(({ algorithm }) => algorithm === 'SHA256')
  if (
    rootPackage?.name !== packageIdentity.name ||
    rootPackage.versionInfo !== packageIdentity.version ||
    rootPackage.packageFileName !== tarball.file ||
    rootChecksum?.checksumValue !== tarball.sha256
  ) {
    throw new Error('SBOM root package does not match the release tarball')
  }

  const described = document.relationships?.filter(
    ({ relationshipType }) => relationshipType === 'DESCRIBES'
  )
  const contained = document.relationships?.filter(
    ({ spdxElementId, relationshipType }) =>
      spdxElementId === rootSpdxId && relationshipType === 'CONTAINS'
  )
  if (
    described?.length !== 1 ||
    described[0].relatedSpdxElement !== rootSpdxId ||
    contained?.length !== inventory.packageCount ||
    contained.some(({ relatedSpdxElement }) => !ids.has(relatedSpdxElement))
  ) {
    throw new Error('SBOM relationships do not match the release inventory')
  }
}
