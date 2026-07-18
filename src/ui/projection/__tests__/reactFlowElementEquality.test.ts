import { describe, expect, it, vi } from 'vitest'

import { areProjectedEdgesEqual, areProjectedNodesEqual } from '../reactFlowElementEquality'

import type { AppEdge, AppNode } from '../../../types/reactflow'

function node(overrides: Partial<AppNode> = {}): AppNode {
  return {
    id: 'node-1',
    type: 'box',
    position: { x: 10, y: 20 },
    data: {
      label: 'Node',
      kind: 'service',
      compactHandleMask: 0,
      onOpenDetails: vi.fn(),
    },
    ...overrides,
  }
}

function edge(overrides: Partial<AppEdge> = {}): AppEdge {
  return {
    id: 'edge-1',
    source: 'node-1',
    target: 'node-2',
    type: 'smart',
    animated: false,
    data: { pathType: 'default', arrowDirection: 'to-target', readOnly: false },
    ...overrides,
  }
}

describe('React Flow projection equality', () => {
  it('ignores recreated callbacks but detects compact-handle changes', () => {
    const current = node()
    const equivalent = node({ data: { ...current.data, onOpenDetails: vi.fn() } })
    const changed = node({ data: { ...current.data, compactHandleMask: 1 } })

    expect(areProjectedNodesEqual(equivalent, current)).toBe(true)
    expect(areProjectedNodesEqual(changed, current)).toBe(false)
  })

  it('detects explicit node-color changes even when render colors are unchanged', () => {
    const current = node({ data: { ...node().data, customBgColor: undefined } })
    const changed = node({ data: { ...current.data, customBgColor: '#ffffff' } })

    expect(areProjectedNodesEqual(changed, current)).toBe(false)
  })

  it('detects edge rendering changes', () => {
    expect(areProjectedEdgesEqual(edge(), edge())).toBe(true)
    expect(areProjectedEdgesEqual(edge({ animated: true }), edge())).toBe(false)
  })
})
