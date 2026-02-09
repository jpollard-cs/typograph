import { describe, expect, it } from 'vitest'

import {
  MAX_QUICK_ACTION_TYPES,
  getQuickActionTypes,
  sanitizeQuickActionTypeIds,
} from '../quickActionTypes'

const nodeTypes = [
  { type: 'agent', label: 'Agent' },
  { type: 'service', label: 'Service' },
  { type: 'tool', label: 'Tool' },
  { type: 'repo', label: 'Repository' },
  { type: 'queue', label: 'Queue' },
]

describe('quickActionTypes', () => {
  it('returns first 4 types when no configuration is provided', () => {
    const quickTypes = getQuickActionTypes(nodeTypes)
    expect(quickTypes.map((t) => t.type)).toEqual(['agent', 'service', 'tool', 'repo'])
  })

  it('uses configured type ids and preserves order', () => {
    const quickTypes = getQuickActionTypes(nodeTypes, ['tool', 'agent', 'queue'])
    expect(quickTypes.map((t) => t.type)).toEqual(['tool', 'agent', 'queue'])
  })

  it('sanitizes invalid ids, duplicates, and enforces max count', () => {
    const ids = sanitizeQuickActionTypeIds(
      ['tool', 'unknown', 'tool', 'agent', 'service', 'repo', 'queue'],
      nodeTypes
    )
    expect(ids).toEqual(['tool', 'agent', 'service', 'repo'])
    expect(ids.length).toBe(MAX_QUICK_ACTION_TYPES)
  })
})
