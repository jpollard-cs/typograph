import { describe, expect, it } from 'vitest'

import {
  TYPOGRAPH_DOCUMENT_FILE_INPUT_ACCEPT,
  TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS,
  TYPOGRAPH_TYPE_PACK_EXTENSIONS,
  TYPOGRAPH_TYPE_PACK_FILE_INPUT_ACCEPT,
  buildFileInputAccept,
  buildTypographFilePickerTypes,
  filterPickedTypographFiles,
} from '../pickTypographOpenFiles'

describe('pickTypographOpenFiles helpers', () => {
  it('builds Chromium open-file-picker types with only simple .json extensions', () => {
    const documentTypes = buildTypographFilePickerTypes('document')
    const packTypes = buildTypographFilePickerTypes('typePack')

    expect(documentTypes).toEqual([
      {
        description: 'Typograph Document (*.json)',
        accept: {
          'application/json': ['.json'],
          'text/json': ['.json'],
        },
      },
    ])
    expect(packTypes).toEqual([
      {
        description: 'Typograph Type Pack (*.json)',
        accept: {
          'application/json': ['.json'],
          'text/json': ['.json'],
        },
      },
    ])

    for (const entry of [...documentTypes, ...packTypes]) {
      for (const extensions of Object.values(entry.accept)) {
        for (const extension of extensions) {
          expect(extension).not.toMatch(/\..+\./)
          expect(extension).toBe('.json')
        }
      }
    }
  })

  it('builds a best-effort accept attribute for the hidden-input fallback', () => {
    expect(buildFileInputAccept(TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS)).toBe(
      '.typograph.json,.typograph-types.json'
    )
    expect(buildFileInputAccept(TYPOGRAPH_TYPE_PACK_EXTENSIONS)).toBe('.typograph-types.json')
    expect(buildFileInputAccept(TYPOGRAPH_DOCUMENT_FILE_INPUT_ACCEPT)).toBe(
      '.json,.typograph.json,.typograph-types.json'
    )
    expect(buildFileInputAccept(TYPOGRAPH_TYPE_PACK_FILE_INPUT_ACCEPT)).toBe(
      '.json,.typograph-types.json'
    )
  })

  it('filters picked .json files down to Typograph documents and packs', () => {
    const files = [
      new File(['{}'], 'arch.typograph.json'),
      new File(['{}'], 'arch.schema.json'),
      new File(['{}'], 'platform.typograph-types.json'),
      new File(['{}'], 'readme.md'),
    ]

    expect(filterPickedTypographFiles('document', files).map((file) => file.name)).toEqual([
      'arch.typograph.json',
      'platform.typograph-types.json',
    ])
    expect(filterPickedTypographFiles('typePack', files).map((file) => file.name)).toEqual([
      'platform.typograph-types.json',
    ])
  })

  it('rejects schema/profile json for Import Type Pack filtering', () => {
    const files = [
      new File(['{}'], 'typograph-document.schema.json'),
      new File(['{}'], 'legacy.json'),
      new File(['{}'], 'platform.typograph-profile.json'),
    ]
    expect(filterPickedTypographFiles('typePack', files)).toEqual([])
  })
})
