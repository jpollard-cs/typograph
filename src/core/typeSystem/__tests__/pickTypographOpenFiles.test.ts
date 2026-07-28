import { describe, expect, it } from 'vitest'

import {
  TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS,
  TYPOGRAPH_TYPE_PACK_EXTENSIONS,
  buildFileInputAccept,
  buildTypographFilePickerTypes,
} from '../pickTypographOpenFiles'

describe('pickTypographOpenFiles helpers', () => {
  it('builds Chromium open-file-picker types for documents and packs', () => {
    expect(buildTypographFilePickerTypes('document')).toEqual([
      {
        description: 'Typograph',
        accept: {
          'application/json': ['.typograph.json', '.typograph-types.json'],
        },
      },
    ])

    expect(buildTypographFilePickerTypes('typePack')).toEqual([
      {
        description: 'Typograph Type Pack',
        accept: {
          'application/json': ['.typograph-types.json'],
        },
      },
    ])
  })

  it('builds a best-effort accept attribute for the hidden-input fallback', () => {
    expect(buildFileInputAccept(TYPOGRAPH_DOCUMENT_OPEN_EXTENSIONS)).toBe(
      '.typograph.json,.typograph-types.json'
    )
    expect(buildFileInputAccept(TYPOGRAPH_TYPE_PACK_EXTENSIONS)).toBe('.typograph-types.json')
  })
})
