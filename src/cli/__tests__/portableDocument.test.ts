import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { createDocument, parseCanonicalDocument } from '../../core/document'
import {
  PortableDocumentError,
  bundlePortableDocument,
  createEjectedDocument,
  escapeJsonForHtmlScript,
  findExternalDocumentReferences,
  loadEjectTemplate,
} from '../portableDocument'
import { sha256Integrity } from '../typeSystemFiles'

const temporaryDirectories: string[] = []

async function temporaryDirectory(label = 'typograph-portable-'): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), label))
  temporaryDirectories.push(directory)
  return directory
}

async function writeJson(filePath: string, value: unknown): Promise<string> {
  await mkdir(path.dirname(filePath), { recursive: true })
  const content = `${JSON.stringify(value, null, 2)}\n`
  await writeFile(filePath, content, 'utf8')
  return sha256Integrity(Buffer.from(content))
}

function ejectTemplate(): string {
  return [
    '<!doctype html>',
    '<meta name="runtime" content="__TYPOGRAPH_RUNTIME_VERSION__">',
    '<meta name="schema" content="__TYPOGRAPH_SCHEMA_VERSION__">',
    '<meta name="digest" content="__TYPOGRAPH_SOURCE_SHA256__">',
    '<script id="typograph-document" type="application/json">__TYPOGRAPH_DOCUMENT_JSON__</script>',
  ].join('\n')
}

async function writeEjectTemplate(directory: string, template = ejectTemplate()): Promise<void> {
  const bytes = Buffer.from(template)
  await writeFile(path.join(directory, 'viewer-template.html'), bytes)
  await writeFile(
    path.join(directory, 'template-manifest.json'),
    `${JSON.stringify({
      schemaVersion: 1,
      template: {
        bytes: bytes.byteLength,
        file: 'viewer-template.html',
        sha256: createHash('sha256').update(bytes).digest('hex'),
      },
    })}\n`,
    'utf8'
  )
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('portable documents', () => {
  it('embeds canonical JSON without allowing a script-envelope breakout', () => {
    const hostileLabel = '</script><script>globalThis.__typographPwned = true</script>\u2028\u2029&'
    const document = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0', title: hostileLabel }),
      snapshot: {
        nodes: [
          {
            id: 'hostile',
            type: 'service',
            label: hostileLabel,
            position: { x: 10, y: 20 },
            data: {},
          },
        ],
        edges: [],
      },
    })

    const first = createEjectedDocument(ejectTemplate(), document, '0.2.0')
    const second = createEjectedDocument(ejectTemplate(), document, '0.2.0')
    const embedded = first.html.match(
      /<script id="typograph-document" type="application\/json">([\s\S]*?)<\/script>/
    )?.[1]

    expect(first).toEqual(second)
    expect(first.digest).toBe(createHash('sha256').update(first.sourceJson).digest('hex'))
    expect(first.html).not.toContain('</script><script>globalThis.__typographPwned')
    expect(first.html).toContain('\\u003c/script\\u003e')
    expect(first.html).toContain('\\u2028\\u2029\\u0026')
    expect(JSON.parse(embedded ?? '{}')).toEqual(JSON.parse(first.sourceJson))
    expect(first.html).toContain('<meta name="runtime" content="0.2.0">')
    expect(first.html).toContain('<meta name="schema" content="2.0.0">')
  })

  it('escapes every HTML-significant script-data character', () => {
    expect(escapeJsonForHtmlScript('{"value":"<&>\u2028\u2029"}')).toBe(
      '{"value":"\\u003c\\u0026\\u003e\\u2028\\u2029"}'
    )
  })

  it('requires an exact runtime version and one of every template placeholder', () => {
    const document = createDocument({ createdWith: '0.1.0' })

    expect(() => createEjectedDocument(ejectTemplate(), document, 'latest')).toThrow(
      /valid semantic version/
    )
    expect(() =>
      createEjectedDocument(
        ejectTemplate().replace('__TYPOGRAPH_SOURCE_SHA256__', ''),
        document,
        '0.1.0'
      )
    ).toThrow(/exactly one __TYPOGRAPH_SOURCE_SHA256__/)
  })

  it('verifies the packaged template before using it', async () => {
    const directory = await temporaryDirectory()
    await writeEjectTemplate(directory)

    await expect(loadEjectTemplate(directory)).resolves.toBe(ejectTemplate())
    await writeFile(
      path.join(directory, 'viewer-template.html'),
      `${ejectTemplate()}\n<!-- tampered -->`
    )
    await expect(loadEjectTemplate(directory)).rejects.toThrow(/integrity check/)
  })

  it('bundles frozen type-pack definitions and records exact provenance', async () => {
    const root = await temporaryDirectory()
    const packSource = './types/platform.typograph-types.json'
    const packIntegrity = await writeJson(path.join(root, packSource), {
      kind: 'typograph.type-pack',
      schemaVersion: '1.0.0',
      id: '@acme/platform',
      version: '1.2.3',
      types: [
        {
          id: 'service',
          label: 'Platform service',
          traits: ['deployable'],
          appearance: { icon: 'fa-solid fa-server', style: { shape: 'card' } },
        },
      ],
    })
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: [packSource],
    })
    await writeJson(path.join(root, 'typograph.lock.json'), {
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      typePacks: [
        {
          id: '@acme/platform',
          version: '1.2.3',
          integrity: packIntegrity,
          source: packSource,
        },
      ],
    })
    await mkdir(path.join(root, 'diagrams'))
    const source = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      configuration: { nodeTypes: [{ type: 'local-note', label: 'Local note' }] },
    })
    const before = structuredClone(source)

    const bundled = await bundlePortableDocument(source, {
      frozenLockfile: true,
      runtimeVersion: '0.2.0',
      sourceDirectory: path.join(root, 'diagrams'),
    })

    expect(source).toEqual(before)
    expect(bundled.createdWith).toBe('0.2.0')
    expect(bundled.configuration.nodeTypes).toEqual([
      { type: 'local-note', label: 'Local note' },
      expect.objectContaining({
        type: '@acme/platform/service',
        label: 'Platform service',
        traits: ['deployable'],
        icon: 'fa-solid fa-server',
        style: expect.objectContaining({ shape: 'card' }),
      }),
    ])
    expect(bundled.typeDependencies).toEqual([
      { id: '@acme/platform', version: '1.2.3', integrity: packIntegrity },
    ])
    expect(bundled.extensions['@typograph/type-system']).toEqual({
      bundled: true,
      dependencies: bundled.typeDependencies,
      schemaVersion: '1.0.0',
    })

    await expect(
      bundlePortableDocument(bundled, {
        runtimeVersion: '9.9.9',
        sourceDirectory: await temporaryDirectory(),
      })
    ).resolves.toEqual(bundled)
  })

  it('preserves document overlay when marking a document bundled', async () => {
    const root = await temporaryDirectory()
    const packSource = './types/platform.typograph-types.json'
    const packIntegrity = await writeJson(path.join(root, packSource), {
      kind: 'typograph.type-pack',
      schemaVersion: '1.0.0',
      id: '@acme/platform',
      version: '1.2.3',
      types: [
        {
          id: 'service',
          label: 'Platform service',
          appearance: { icon: 'fa-solid fa-server', style: { shape: 'card' } },
        },
      ],
    })
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: [packSource],
    })
    await writeJson(path.join(root, 'typograph.lock.json'), {
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      typePacks: [
        {
          id: '@acme/platform',
          version: '1.2.3',
          integrity: packIntegrity,
          source: packSource,
        },
      ],
    })
    await mkdir(path.join(root, 'diagrams'))

    const source = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      extensions: {
        '@typograph/type-system': {
          schemaVersion: '1.1.0',
          packs: [],
          overlay: {
            disabledTypeIds: ['@acme/platform/service'],
            typeOverrides: { '@acme/platform/service': { label: 'Svc' } },
          },
        },
      },
    })

    const bundled = await bundlePortableDocument(source, {
      frozenLockfile: true,
      runtimeVersion: '0.2.0',
      sourceDirectory: path.join(root, 'diagrams'),
    })

    expect(bundled.extensions['@typograph/type-system']).toMatchObject({
      bundled: true,
      overlay: {
        disabledTypeIds: ['@acme/platform/service'],
        typeOverrides: { '@acme/platform/service': { label: 'Svc' } },
      },
    })
  })

  it('refuses unresolved external dependencies outside a Typograph project', async () => {
    const root = await temporaryDirectory()
    const document = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      typeDependencies: [
        {
          id: '@acme/missing',
          version: '1.0.0',
          integrity: `sha256-${'A'.repeat(43)}=`,
        },
      ],
    })

    await expect(
      bundlePortableDocument(document, {
        runtimeVersion: '0.1.0',
        sourceDirectory: root,
      })
    ).rejects.toBeInstanceOf(PortableDocumentError)
  })

  it('reports conservative external-reference paths for strict mode', () => {
    const document = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      metadata: {
        internal: 'diagram.typograph.json',
        remote: 'See https://example.test/architecture',
        file: 'file:///tmp/diagram.json',
      },
    })

    expect(findExternalDocumentReferences(document)).toEqual([
      '$.metadata.file',
      '$.metadata.remote',
    ])
  })
})
