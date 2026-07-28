import { describe, expect, it } from 'vitest'

import { MAX_TYPE_SYSTEM_FILE_BYTES } from '../../json/jsonSafety'
import {
  TypeSystemParseError,
  parseTypePackArtifactBytes,
  parseTypeSystemArtifactBytes,
} from '../parseTypePackArtifact'

function typePack(id = '@acme/platform', version = '1.0.0') {
  return {
    kind: 'typograph.type-pack',
    schemaVersion: '1.0.0',
    id,
    version,
    types: [{ id: 'service', label: 'Service' }],
  }
}

describe('parseTypePackArtifactBytes', () => {
  it('parses a valid type pack through TypePackSchema', () => {
    const text = `${JSON.stringify(typePack())}\n`
    const parsed = parseTypePackArtifactBytes(
      new TextEncoder().encode(text),
      'platform.typograph-types.json'
    )
    expect(parsed.artifact.id).toBe('@acme/platform')
    expect(parsed.value).toMatchObject({ kind: 'typograph.type-pack' })
  })

  it('rejects oversize pack bytes', () => {
    const bytes = new Uint8Array(MAX_TYPE_SYSTEM_FILE_BYTES + 1)
    try {
      parseTypeSystemArtifactBytes(bytes, 'large.typograph-types.json')
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(TypeSystemParseError)
      expect(error).toMatchObject({ code: 'file-too-large' })
    }
  })

  it('rejects __proto__ keys as invalid artifacts', () => {
    const content = JSON.stringify(typePack()).replace(
      '"types"',
      '"__proto__":{"polluted":true},"types"'
    )
    try {
      parseTypePackArtifactBytes(new TextEncoder().encode(content), 'bad.typograph-types.json')
      expect.unreachable()
    } catch (error) {
      expect(error).toMatchObject({ code: 'invalid-artifact' })
    }
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
  })

  it('rejects schema-invalid packs after safety checks', () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ kind: 'typograph.type-pack' }))
    try {
      parseTypePackArtifactBytes(bytes, 'incomplete.typograph-types.json')
      expect.unreachable()
    } catch (error) {
      expect(error).toMatchObject({ code: 'invalid-artifact' })
    }
  })
})
