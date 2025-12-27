import { GraphDoc, TGraphDoc, DEFAULT_DOC } from './graphSchema'

export function migrateToDoc(raw: any): TGraphDoc {
    // 1. Handle legacy/plain formats
    if (!raw) return DEFAULT_DOC

    // If it's already a valid doc, return it (Zod parse will strip unknown fields by default unless we use passthrough, 
    // but for now strict validation is safer for the core schema)
    if (raw.kind === 'orchestrator.graph') {
        try {
            const parsed = GraphDoc.parse(raw)
            if (!parsed.configuration?.nodeTypes) {
                parsed.configuration = {
                    ...parsed.configuration,
                    nodeTypes: DEFAULT_DOC.configuration?.nodeTypes
                }
            }
            return parsed
        } catch (e) {
            console.warn('Schema validation failed, attempting partial recovery', e)
        }
    }

    // 2. Handle "Snapshot only" format (just nodes/edges array)
    if (Array.isArray(raw.nodes) && Array.isArray(raw.edges)) {
        return {
            ...DEFAULT_DOC,
            snapshot: { nodes: raw.nodes, edges: raw.edges },
            events: []
        }
    }

    // 3. Handle "V0" format (implicit version)
    if (raw.snapshot && Array.isArray(raw.snapshot.nodes) && Array.isArray(raw.snapshot.edges)) {
        return {
            kind: 'orchestrator.graph',
            version: raw.version || '1.0.0',
            title: raw.title || 'Orchestrator Diagram',
            theme: raw.theme || 'neutral',
            snapshot: raw.snapshot,
            events: Array.isArray(raw.events) ? raw.events : [],
            configuration: {
                ...raw.configuration,
                nodeTypes: raw.configuration?.nodeTypes || DEFAULT_DOC.configuration?.nodeTypes
            }
        }
    }

    return DEFAULT_DOC
}

// Future: Add specific version migrations here
// export const MIGRATIONS = {
//   '1.0.0': (doc) => doc,
//   '1.1.0': (doc) => { ...transform... }
// }
