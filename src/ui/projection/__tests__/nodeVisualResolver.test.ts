import { describe, expect, it } from 'vitest'

import { createNodeVisualResolver } from '../nodeVisualResolver'

describe('createNodeVisualResolver', () => {
  it('resolves and reuses visuals for the same exact request', () => {
    const resolver = createNodeVisualResolver({
      colorVisionMode: 'default',
      theme: 'light',
      nodeTypes: [
        {
          type: 'service',
          label: 'Service',
          style: { bgColor: '#fef3c7', textColor: '#1f2937' },
        },
      ],
    })
    const request = {
      kind: 'service',
      isRemote: false,
      bgColor: '#fef3c7',
      textColor: '#1f2937',
      borderColor: undefined,
    }

    expect(resolver.styleFor('service')).toEqual({
      bgColor: '#fef3c7',
      textColor: '#1f2937',
    })
    expect(resolver.colorsFor(request)).toBe(resolver.colorsFor(request))
  })

  it('projects custom type colors through the selected color-vision palette', () => {
    const resolver = createNodeVisualResolver({
      colorVisionMode: 'red-green',
      nodeTypes: undefined,
      theme: 'light',
    })

    const original = resolver.colorsFor({
      kind: 'customer-defined-type',
      isRemote: false,
      bgColor: '#00ff00',
      textColor: '#111827',
      borderColor: '#ff0000',
    })
    const sameKindWithDifferentDocumentColors = resolver.colorsFor({
      kind: 'customer-defined-type',
      isRemote: false,
      bgColor: '#112233',
      textColor: '#111827',
      borderColor: '#445566',
    })

    expect(original.bgColor).not.toBe('#00ff00')
    expect(original.borderColor).not.toBe('#ff0000')
    expect(sameKindWithDifferentDocumentColors.bgColor).toBe(original.bgColor)
    expect(sameKindWithDifferentDocumentColors.borderColor).toBe(original.borderColor)
    expect(sameKindWithDifferentDocumentColors).toBe(original)
  })

  it('uses a dark palette variant without changing remote reference styling', () => {
    const resolver = createNodeVisualResolver({
      colorVisionMode: 'blue-yellow',
      nodeTypes: undefined,
      theme: 'dark',
    })
    const request = {
      kind: 'remote-reference',
      isRemote: true,
      bgColor: '#123456',
      textColor: '#ffffff',
      borderColor: '#abcdef',
    }

    expect(resolver.colorsFor(request)).toMatchObject({
      bgColor: '#123456',
      borderColor: '#abcdef',
    })
  })
})
