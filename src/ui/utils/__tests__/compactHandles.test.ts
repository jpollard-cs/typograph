import { describe, expect, it } from 'vitest'

import { buildCompactHandleMasks, COMPACT_HANDLE_BITS } from '../compactHandles'

describe('buildCompactHandleMasks', () => {
  it('collects only explicitly referenced handles for each endpoint', () => {
    const masks = buildCompactHandleMasks([
      {
        source: 'one',
        target: 'two',
        sourceHandle: 'source-right',
        targetHandle: 'target-left',
      },
      {
        source: 'one',
        target: 'three',
        sourceHandle: 'source-bottom',
        targetHandle: 'target-top',
      },
    ])

    expect(masks.get('one')).toBe(
      COMPACT_HANDLE_BITS.sourceRight | COMPACT_HANDLE_BITS.sourceBottom
    )
    expect(masks.get('two')).toBe(COMPACT_HANDLE_BITS.targetLeft)
    expect(masks.get('three')).toBe(COMPACT_HANDLE_BITS.targetTop)
  })

  it('does not add masks for default or unknown handles', () => {
    const masks = buildCompactHandleMasks([
      { source: 'one', target: 'two' },
      { source: 'two', target: 'three', sourceHandle: 'custom-handle' },
    ])

    expect(masks.size).toBe(0)
  })
})
