export const COMPACT_HANDLE_BITS = {
  sourceTop: 1 << 0,
  targetTop: 1 << 1,
  targetRight: 1 << 2,
  sourceRight: 1 << 3,
  sourceBottom: 1 << 4,
  targetBottom: 1 << 5,
  sourceLeft: 1 << 6,
  targetLeft: 1 << 7,
} as const

export const ALL_COMPACT_HANDLE_BITS = Object.values(COMPACT_HANDLE_BITS).reduce(
  (mask, bit) => mask | bit,
  0
)

const HANDLE_BIT_BY_ID: Readonly<Record<string, number>> = {
  'source-top': COMPACT_HANDLE_BITS.sourceTop,
  'target-top': COMPACT_HANDLE_BITS.targetTop,
  'target-right': COMPACT_HANDLE_BITS.targetRight,
  'source-right': COMPACT_HANDLE_BITS.sourceRight,
  'source-bottom': COMPACT_HANDLE_BITS.sourceBottom,
  'target-bottom': COMPACT_HANDLE_BITS.targetBottom,
  'source-left': COMPACT_HANDLE_BITS.sourceLeft,
  'target-left': COMPACT_HANDLE_BITS.targetLeft,
}

interface EdgeHandles {
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
}

export function buildCompactHandleMasks(edges: ReadonlyArray<EdgeHandles>): Map<string, number> {
  const masks = new Map<string, number>()

  for (const edge of edges) {
    const sourceBit = edge.sourceHandle ? HANDLE_BIT_BY_ID[edge.sourceHandle] : undefined
    if (sourceBit !== undefined) {
      masks.set(edge.source, (masks.get(edge.source) ?? 0) | sourceBit)
    }

    const targetBit = edge.targetHandle ? HANDLE_BIT_BY_ID[edge.targetHandle] : undefined
    if (targetBit !== undefined) {
      masks.set(edge.target, (masks.get(edge.target) ?? 0) | targetBit)
    }
  }

  return masks
}
