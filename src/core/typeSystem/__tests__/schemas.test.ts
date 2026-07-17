import { describe, expect, it } from 'vitest'

import { LockfileSchema, ProfileSchema, ProjectConfigSchema, TypePackSchema } from '../schemas'

const INTEGRITY = `sha256-${'A'.repeat(43)}=`

function validTypePack() {
  return {
    kind: 'typograph.type-pack',
    schemaVersion: '1.0.0',
    id: '@acme/software-architecture',
    version: '2.1.0',
    types: [
      {
        id: 'service',
        label: 'Service',
        traits: ['deployable', 'network-target'],
        propertiesSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string' },
          },
        },
        appearance: {
          icon: 'server',
          style: { bgColor: '#ffffff', shape: 'rounded' },
        },
      },
    ],
  }
}

describe('type-system artifact schemas', () => {
  it('accepts a data-only type pack and preserves additive fields', () => {
    const result = TypePackSchema.parse({
      ...validTypePack(),
      futureMetadata: { stable: true },
    })

    expect(result.futureMetadata).toEqual({ stable: true })
    expect(result.types[0]?.traits).toEqual(['deployable', 'network-target'])
  })

  it('rejects unscoped IDs, version ranges, and duplicate local type IDs', () => {
    const result = TypePackSchema.safeParse({
      ...validTypePack(),
      id: 'software-architecture',
      version: '^2.1.0',
      types: [validTypePack().types[0], validTypePack().types[0]],
    })

    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error.issues.map((issue) => issue.message)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('scoped ID'),
        expect.stringContaining('exact semantic version'),
        expect.stringContaining('Duplicate type ID'),
      ])
    )
  })

  it('rejects executable fields and non-JSON extension values', () => {
    const withModule = TypePackSchema.safeParse({
      ...validTypePack(),
      moduleUrl: 'https://example.test/renderer.js',
    })
    const withFunction = TypePackSchema.safeParse({
      ...validTypePack(),
      futureMetadata: () => 'not data',
    })
    const withRemoteRenderer = TypePackSchema.safeParse({
      ...validTypePack(),
      types: [
        {
          ...validTypePack().types[0],
          appearance: { renderer: './renderer.js' },
        },
      ],
    })

    expect(withModule.success).toBe(false)
    expect(withFunction.success).toBe(false)
    expect(withRemoteRenderer.success).toBe(false)
  })

  it('allows local JSON Schema references but rejects external references', () => {
    const local = {
      ...validTypePack(),
      types: [
        {
          ...validTypePack().types[0],
          propertiesSchema: {
            $defs: { owner: { type: 'string' } },
            $ref: '#/$defs/owner',
          },
        },
      ],
    }
    const external = {
      ...validTypePack(),
      types: [
        {
          ...validTypePack().types[0],
          propertiesSchema: { $ref: 'https://example.test/schema.json' },
        },
      ],
    }

    expect(TypePackSchema.safeParse(local).success).toBe(true)
    expect(TypePackSchema.safeParse(external).success).toBe(false)
  })

  it('accepts declarative profiles without activating executable plugins', () => {
    const profile = ProfileSchema.parse({
      kind: 'typograph.profile',
      schemaVersion: '1.0.0',
      id: '@acme/service-design',
      version: '1.0.0',
      typePacks: ['@acme/software-architecture'],
      defaults: { theme: 'neutral' },
      suggestedPlugins: ['@acme/ownership-validator'],
    })

    expect(profile.suggestedPlugins).toEqual(['@acme/ownership-validator'])
    expect(
      ProfileSchema.safeParse({
        ...profile,
        installHook: 'npm install something',
      }).success
    ).toBe(false)
    expect(
      ProfileSchema.safeParse({
        ...profile,
        typePacks: ['@acme/software-architecture', '@acme/software-architecture'],
      }).success
    ).toBe(false)
  })

  it('only accepts project-contained artifact paths', () => {
    const base = {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
    }

    expect(
      ProjectConfigSchema.safeParse({
        ...base,
        typePacks: ['./types/platform.typograph-types.json'],
        profiles: ['./profiles/service.typograph-profile.json'],
      }).success
    ).toBe(true)
    expect(
      ProjectConfigSchema.safeParse({
        ...base,
        typePacks: ['../outside.typograph-types.json'],
      }).success
    ).toBe(false)
    expect(
      ProjectConfigSchema.safeParse({
        ...base,
        typePacks: ['https://example.test/types.typograph-types.json'],
      }).success
    ).toBe(false)
  })

  it('requires unique, integrity-locked artifacts from approved source classes', () => {
    const baseEntry = {
      id: '@acme/software-architecture',
      version: '2.1.0',
      integrity: INTEGRITY,
      source: './types/platform.typograph-types.json',
    }

    expect(
      LockfileSchema.safeParse({
        kind: 'typograph.lock',
        schemaVersion: '1.0.0',
        typePacks: [baseEntry],
      }).success
    ).toBe(true)
    expect(
      LockfileSchema.safeParse({
        kind: 'typograph.lock',
        schemaVersion: '1.0.0',
        typePacks: [baseEntry, baseEntry],
      }).success
    ).toBe(false)
    expect(
      LockfileSchema.safeParse({
        kind: 'typograph.lock',
        schemaVersion: '1.0.0',
        typePacks: [{ ...baseEntry, source: 'https://example.test/pack.json' }],
      }).success
    ).toBe(false)
    expect(
      LockfileSchema.safeParse({
        kind: 'typograph.lock',
        schemaVersion: '1.0.0',
        typePacks: [{ ...baseEntry, source: './types/../platform.typograph-types.json' }],
      }).success
    ).toBe(false)
  })
})
