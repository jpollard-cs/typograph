import { GraphDoc, TGraphDoc, TGraphEdge, TGraphEvent, DEFAULT_DOC } from './graphSchema'
import { normalizeLegacyScopedNodeTypeStyles } from './nodeTypeStyles'

/**
 * Shape of edges during migration (before validation)
 */
interface LegacyEdge {
  id: string
  source: string
  target: string
  style?: {
    arrowDirection?: string
    [key: string]: unknown
  }
  [key: string]: unknown
}

/**
 * Type guard to check if value is a record/object
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function migrateToDoc(raw: unknown): TGraphDoc {
  // 1. Handle legacy/plain formats
  if (!raw || !isRecord(raw)) return DEFAULT_DOC

  // If it's already a valid doc, return it (Zod parse will strip unknown fields by default unless we use passthrough,
  // but for now strict validation is safer for the core schema)
  if (raw.kind === 'orchestrator.graph') {
    try {
      const parsed = GraphDoc.parse(raw)
      if (!parsed.configuration?.nodeTypes) {
        parsed.configuration = {
          ...parsed.configuration,
          nodeTypes: DEFAULT_DOC.configuration?.nodeTypes,
        }
      }

      const normalizedNodeTypes = normalizeLegacyScopedNodeTypeStyles(
        parsed.configuration?.nodeTypes
      )
      // Migrate old arrowDirection values to new terminology
      const migrationMap: Record<string, 'to-target' | 'to-source' | 'both'> = {
        forward: 'to-target',
        backward: 'to-source',
        bidirectional: 'both',
      }
      const migratedEdges: TGraphEdge[] = parsed.snapshot.edges.map((edge) => {
        const oldDirection = edge.style?.arrowDirection
        if (oldDirection && migrationMap[oldDirection]) {
          return {
            ...edge,
            style: {
              ...edge.style,
              arrowDirection: migrationMap[oldDirection],
            },
          }
        }
        return edge
      })
      return {
        ...parsed,
        configuration: {
          ...parsed.configuration,
          nodeTypes: normalizedNodeTypes ?? parsed.configuration?.nodeTypes,
        },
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
  const rawSnapshot = raw.snapshot
  if (
    isRecord(rawSnapshot) &&
    Array.isArray(rawSnapshot.nodes) &&
    Array.isArray(rawSnapshot.edges)
  ) {
    // Migrate old arrowDirection values to new terminology
    const migrationMap: Record<string, 'to-target' | 'to-source' | 'both'> = {
      forward: 'to-target',
      backward: 'to-source',
      bidirectional: 'both',
    }
    const migratedEdges = (rawSnapshot.edges as LegacyEdge[]).map((edge) => {
      const oldValue = edge.style?.arrowDirection
      if (oldValue && typeof oldValue === 'string' && migrationMap[oldValue]) {
        return {
          ...edge,
          style: {
            ...edge.style,
            arrowDirection: migrationMap[oldValue],
          },
        }
      }
      return edge
    })

    const rawConfig = raw.configuration
    const nodeTypes = (
      isRecord(rawConfig) && Array.isArray(rawConfig.nodeTypes)
        ? rawConfig.nodeTypes
        : DEFAULT_DOC.configuration?.nodeTypes
    ) as NonNullable<TGraphDoc['configuration']>['nodeTypes']
    const normalizedNodeTypes = normalizeLegacyScopedNodeTypeStyles(nodeTypes)

    return {
      kind: 'orchestrator.graph',
      version: typeof raw.version === 'string' ? raw.version : '1.0.0',
      title: typeof raw.title === 'string' ? raw.title : 'Orchestrator Diagram',
      theme: (raw.theme as TGraphDoc['theme']) || 'neutral',
      snapshot: {
        nodes: rawSnapshot.nodes as TGraphDoc['snapshot']['nodes'],
        edges: migratedEdges as TGraphDoc['snapshot']['edges'],
      },
      events: Array.isArray(raw.events) ? (raw.events as unknown as TGraphEvent[]) : [],
      configuration: {
        ...(isRecord(rawConfig) ? rawConfig : {}),
        nodeTypes: normalizedNodeTypes ?? nodeTypes,
      },
    }
  }

  return DEFAULT_DOC
}

// Future: Add specific version migrations here
// export const MIGRATIONS = {
//   '1.0.0': (doc) => doc,
//   '1.1.0': (doc) => { ...transform... }
// }
