import { describe, expect, it } from 'vitest'

import { MAX_DOCUMENT_FILE_BYTES } from '../../json/jsonSafety'
import { DocumentParseError, parseDocumentJsonBytes } from '../parseDocumentJson'

describe('parseDocumentJsonBytes', () => {
  it('parses a happy-path document', () => {
    const text = '{"kind":"typograph.document","nodes":[]}'
    const parsed = parseDocumentJsonBytes(new TextEncoder().encode(text), 'demo.typograph.json')
    expect(parsed.text).toBe(text)
    expect(parsed.value).toEqual({ kind: 'typograph.document', nodes: [] })
  })

  it('rejects oversize byte payloads before decode', () => {
    const bytes = new Uint8Array(MAX_DOCUMENT_FILE_BYTES + 1)
    try {
      parseDocumentJsonBytes(bytes, 'huge.typograph.json')
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(DocumentParseError)
      expect(error).toMatchObject({ code: 'file-too-large' })
    }
  })

  it('rejects invalid UTF-8', () => {
    try {
      parseDocumentJsonBytes(new Uint8Array([0xc3, 0x28]), 'bad.json')
      expect.unreachable()
    } catch (error) {
      expect(error).toMatchObject({ code: 'invalid-json' })
      expect(String(error)).toMatch(/UTF-8/)
    }
  })

  it('rejects __proto__ keys as unsafe JSON', () => {
    const bytes = new TextEncoder().encode('{"__proto__":{"polluted":true}}')
    try {
      parseDocumentJsonBytes(bytes, 'unsafe.json')
      expect.unreachable()
    } catch (error) {
      expect(error).toMatchObject({ code: 'unsafe-json' })
    }
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
  })
})
