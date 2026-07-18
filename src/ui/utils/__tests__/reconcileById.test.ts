import { describe, expect, it } from 'vitest'

import { reconcileById } from '../reconcileById'

describe('reconcileById', () => {
  const equalValue = (a: { id: string; value: number }, b: { id: string; value: number }) =>
    a.value === b.value

  it('returns the current array when every candidate is equivalent', () => {
    const current = [
      { id: 'one', value: 1 },
      { id: 'two', value: 2 },
    ]
    const candidates = current.map((item) => ({ ...item }))

    expect(reconcileById(current, candidates, equalValue)).toBe(current)
  })

  it('reuses unchanged elements when one candidate changes', () => {
    const current = [
      { id: 'one', value: 1 },
      { id: 'two', value: 2 },
    ]
    const candidates = [
      { id: 'one', value: 10 },
      { id: 'two', value: 2 },
    ]

    const result = reconcileById(current, candidates, equalValue)

    expect(result).not.toBe(current)
    expect(result[0]).toBe(candidates[0])
    expect(result[1]).toBe(current[1])
  })

  it('preserves identities while applying a changed order', () => {
    const current = [
      { id: 'one', value: 1 },
      { id: 'two', value: 2 },
    ]
    const candidates = [
      { id: 'two', value: 2 },
      { id: 'one', value: 1 },
    ]

    const result = reconcileById(current, candidates, equalValue)

    expect(result).not.toBe(current)
    expect(result).toEqual([current[1], current[0]])
  })
})
