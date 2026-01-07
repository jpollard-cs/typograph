import { DEFAULT_DOC } from './defaultDoc'
import { GraphDoc, TGraphDoc, TGraphEdge } from './graphSchema'

type ArrowDirection = NonNullable<NonNullable<TGraphEdge['style']>['arrowDirection']>

const ARROW_DIRECTION_MIGRATION: Record<string, ArrowDirection> = {
  forward: 'to-target',
  backward: 'to-source',
  bidirectional: 'both',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function migrateEdgeArrowDirection(edge: TGraphEdge): TGraphEdge {
  const oldDirection = edge.style?.arrowDirection as string | undefined
  if (oldDirection && ARROW_DIRECTION_MIGRATION[oldDirection]) {
    return {
      ...edge,
      style: {
        ...edge.style,
        arrowDirection: ARROW_DIRECTION_MIGRATION[oldDirection],
      },
    }
  }
  return edge
}

export function migrateToDoc(raw: unknown): TGraphDoc {
  // 1. Handle null/undefined
  if (!raw) return DEFAULT_DOC

  // Type guard for record
  if (!isRecord(raw)) return DEFAULT_DOC

  // If it's already a valid doc, return it
  if (raw.kind === 'orchestrator.graph') {
    try {
      const parsed = GraphDoc.parse(raw)
      if (!parsed.configuration?.nodeTypes) {
        parsed.configuration = {
          ...parsed.configuration,
          nodeTypes: DEFAULT_DOC.configuration?.nodeTypes,
        }
      }
      // Migrate old arrowDirection values
      const migratedEdges = parsed.snapshot.edges.map(migrateEdgeArrowDirection)
      return {
        ...parsed,
        snapshot: {
          ...parsed.snapshot,
          edges: migratedEdges,
        },
      }
    } catch (e) {
      console.warn('Schema validation failed, attempting partial recovery', e)
    }
  }

  // 2. Handle "Snapshot only" format (just nodes/edges array)
  if (Array.isArray(raw.nodes) && Array.isArray(raw.edges)) {
    return {
      ...DEFAULT_DOC,
      snapshot: {
        nodes: raw.nodes as TGraphDoc['snapshot']['nodes'],
        edges: raw.edges as TGraphDoc['snapshot']['edges'],
      },
      events: [],
    }
  }

  // 3. Handle "V0" format (implicit version)
  if (
    isRecord(raw.snapshot) &&
    Array.isArray(raw.snapshot.nodes) &&
    Array.isArray(raw.snapshot.edges)
  ) {
    // Migrate old arrowDirection values
    const migratedEdges = (raw.snapshot.edges as TGraphEdge[]).map(migrateEdgeArrowDirection)
    const config = isRecord(raw.configuration) ? raw.configuration : {}

    return {
      kind: 'orchestrator.graph',
      version: typeof raw.version === 'string' ? raw.version : '1.0.0',
      title: typeof raw.title === 'string' ? raw.title : 'Orchestrator Diagram',
      theme: (raw.theme as TGraphDoc['theme']) || 'neutral',
      snapshot: {
        nodes: raw.snapshot.nodes as TGraphDoc['snapshot']['nodes'],
        edges: migratedEdges,
      },
      events: Array.isArray(raw.events) ? (raw.events as TGraphDoc['events']) : [],
      configuration: {
        ...config,
        nodeTypes:
          (config.nodeTypes as TGraphDoc['configuration']) || DEFAULT_DOC.configuration?.nodeTypes,
      } as TGraphDoc['configuration'],
    }
  }

  return DEFAULT_DOC
}

// Future: Add specific version migrations here
// export const MIGRATIONS = {
//   '1.0.0': (doc) => doc,
//   '1.1.0': (doc) => { ...transform... }
// }
