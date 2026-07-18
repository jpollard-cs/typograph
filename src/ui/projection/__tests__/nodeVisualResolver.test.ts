import { describe, expect, it } from 'vitest'

import { createNodeVisualResolver } from '../nodeVisualResolver'

describe('createNodeVisualResolver', () => {
  it('resolves and reuses visuals for the same exact request', () => {
    const resolver = createNodeVisualResolver({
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
})
