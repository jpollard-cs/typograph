import { produce } from 'immer'

import type { TGraphDoc, TGraphEvent, TGraphState, TGraphNode, TGraphEdge } from './graphSchema'

export function emptyState(): TGraphState {
  return { nodes: [], edges: [] }
}

export function applyEvent(state: TGraphState, ev: TGraphEvent): TGraphState {
  // Cast payload to Record for dynamic property access (event payloads vary by op type)
  const payload = ev.payload as Record<string, unknown>

  return produce(state, (draft) => {
    switch (ev.op) {
      case 'add_node': {
        draft.nodes.push(payload.node as TGraphNode)
        break
      }
      case 'update_node': {
        const { id, patch } = payload
        const n = draft.nodes.find((n) => n.id === (id as string))
        if (n) Object.assign(n, patch as Partial<TGraphNode>)
        break
      }
      case 'move_node': {
        const { id, position } = payload
        const n = draft.nodes.find((n) => n.id === (id as string))
        if (n) n.position = position as { x: number; y: number }
        break
      }
      case 'remove_node': {
        const { id } = payload
        draft.nodes = draft.nodes.filter((n) => n.id !== (id as string))
        draft.edges = draft.edges.filter(
          (e) => e.source !== (id as string) && e.target !== (id as string)
        )
        break
      }
      case 'add_edge': {
        draft.edges.push(payload.edge as TGraphEdge)
        break
      }
      case 'remove_edge': {
        const { id } = payload
        draft.edges = draft.edges.filter((e) => e.id !== (id as string))
        break
      }
      case 'update_edge': {
        const { id, patch } = payload
        const e = draft.edges.find((e) => e.id === (id as string))
        if (e) Object.assign(e, patch as Partial<TGraphEdge>)
        break
      }
      case 'bulk_update_positions': {
        const map = payload.positions as Record<string, { x: number; y: number }>
        draft.nodes.forEach((n) => {
          if (map[n.id]) n.position = map[n.id]
        })
        break
      }
      case 'set_title':
      case 'set_theme':
        // no-op here; those live on doc (not state). handled by caller
        break
      default:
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

export function newEvent(op: TGraphEvent['op'], payload: TGraphEvent['payload']): TGraphEvent {
  return {
    id: cryptoRandomId(),
    ts: Date.now(),
    actor: 'user',
    op,
    payload,
  }
}

export function cryptoRandomId(): string {
  // simple id generator (not crypto-strong in node < 19 but fine for local)
  return 'e_' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}
