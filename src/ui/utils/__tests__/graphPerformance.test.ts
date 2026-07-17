import { describe, expect, it } from 'vitest'

import { isLargeGraph, LARGE_GRAPH_NODE_THRESHOLD, shouldAutoFitGraph } from '../graphPerformance'

describe('graphPerformance', () => {
  it('switches to large-graph mode at the threshold', () => {
    expect(isLargeGraph(LARGE_GRAPH_NODE_THRESHOLD - 1)).toBe(false)
    expect(isLargeGraph(LARGE_GRAPH_NODE_THRESHOLD)).toBe(true)
  })

  it('auto-fits only non-empty, ordinary diagrams', () => {
    expect(shouldAutoFitGraph(0)).toBe(false)
    expect(shouldAutoFitGraph(LARGE_GRAPH_NODE_THRESHOLD - 1)).toBe(true)
    expect(shouldAutoFitGraph(LARGE_GRAPH_NODE_THRESHOLD)).toBe(false)
  })
})
