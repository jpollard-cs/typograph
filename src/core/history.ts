import { produce } from 'immer'

import type {
  TGraphDoc,
  TGraphEvent,
  TGraphState,
  TAddNodePayload,
  TUpdateNodePayload,
  TMoveNodePayload,
  TRemoveNodePayload,
  TAddEdgePayload,
  TUpdateEdgePayload,
  TRemoveEdgePayload,
  TBulkUpdatePositionsPayload,
} from './graphSchema'

export function emptyState(): TGraphState {
  return { nodes: [], edges: [] }
}

// Non-transaction event type for explicit narrowing (breaks recursive type instantiation)
type NonTransactionEvent = Exclude<TGraphEvent, { op: 'transaction' }>

export function applyEvent(state: TGraphState, ev: TGraphEvent): TGraphState {
  // Handle transactions outside produce to avoid type recursion depth
  if (ev.op === 'transaction') {
    let result = state
    for (const nested of ev.payload.events) {
      result = applyEvent(result, nested)
    }
    return result
  }

  // Explicit type cast to non-transaction event breaks recursion
  const event = ev as NonTransactionEvent

  return produce(state, (draft) => {
    switch (event.op) {
      case 'add_node': {
        const { node, id, type, label, position, data } = event.payload
        if (node) {
          // @ts-expect-error TS2589: Immer WritableDraft + recursive TGraphEvent union exceeds type depth.
          draft.nodes.push(node)
        } else if (id && type && label && position) {
          draft.nodes.push({ id, type, label, position, data: data ?? {} })
        }
        break
      }
      case 'update_node': {
        const { id, patch } = event.payload
        const n = draft.nodes.find((n) => n.id === id)
        if (n) Object.assign(n, patch)
        break
      }
      case 'move_node': {
        const { id, position } = event.payload
        const n = draft.nodes.find((n) => n.id === id)
        if (n) n.position = position
        break
      }
      case 'remove_node': {
        const { id } = event.payload
        draft.nodes = draft.nodes.filter((n) => n.id !== id)
        draft.edges = draft.edges.filter((e) => e.source !== id && e.target !== id)
        break
      }
      case 'add_edge': {
        const payload = event.payload
        if (payload.edge) {
          // The types are correct at schema level; runtime behavior is correct.
          draft.edges.push({
            id: payload.edge.id,
            source: payload.edge.source,
            target: payload.edge.target,
            label: payload.edge.label,
            style: payload.edge.style,
            data: payload.edge.data,
            sourceHandle: payload.edge.sourceHandle,
            targetHandle: payload.edge.targetHandle,
          })
        } else if (payload.id && payload.source && payload.target) {
          draft.edges.push({ id: payload.id, source: payload.source, target: payload.target })
        }
        break
      }
      case 'remove_edge': {
        const { id } = event.payload
        draft.edges = draft.edges.filter((e) => e.id !== id)
        break
      }
      case 'update_edge': {
        const { id, patch } = event.payload
        const e = draft.edges.find((e) => e.id === id)
        if (e && patch) Object.assign(e, patch)
        break
      }
      case 'bulk_update_positions': {
        const { positions } = event.payload
        draft.nodes.forEach((n) => {
          if (positions[n.id]) n.position = positions[n.id]
        })
        break
      }
      case 'set_title':
      case 'set_theme':
        // no-op here; those live on doc (not state). handled by caller
        break
    }
  })
}

export function replay(doc: TGraphDoc, upto: number): TGraphState {
  let s = doc.snapshot
  for (let i = 0; i < upto; i++) {
    s = applyEvent(s, doc.events[i])
  }
  return s
}

// Typed payload options for newEvent
type EventPayload =
  | TAddNodePayload
  | TUpdateNodePayload
  | TMoveNodePayload
  | TRemoveNodePayload
  | TAddEdgePayload
  | TUpdateEdgePayload
  | TRemoveEdgePayload
  | TBulkUpdatePositionsPayload
  | { title: string }
  | { theme: string }
  | { events: TGraphEvent[] }

export function newEvent<T extends TGraphEvent['op']>(op: T, payload: EventPayload): TGraphEvent {
  return {
    id: cryptoRandomId(),
    ts: Date.now(),
    actor: 'user',
    op,
    payload,
  } as TGraphEvent
}

export function cryptoRandomId(): string {
  // simple id generator (not crypto-strong in node < 19 but fine for local)
  return 'e_' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}
