import ELK, { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { TGraphState } from './graphSchema'

const elk = new ELK()

export async function elkLayout(state: TGraphState): Promise<Record<string,{x:number,y:number}>> {
  const elkNodes: ElkNode[] = state.nodes.map(n => ({
    id: n.id,
    width: 220,
    height: 64,
    layoutOptions: {
      'org.eclipse.elk.portConstraints': 'FIXED_SIDE'
    }
  }))

  const elkEdges: ElkExtendedEdge[] = state.edges.map(e => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target]
  }))

  const g = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.spacing.nodeNodeBetweenLayers': '60',
      'elk.spacing.nodeNode': '40',
      'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
      'elk.edgeRouting': 'ORTHOGONAL'
    },
    children: elkNodes,
    edges: elkEdges
  })

  // map id -> position
  const pos: Record<string,{x:number,y:number}> = {}
  g.children?.forEach(c => {
    pos[c.id] = { x: c.x ?? 0, y: c.y ?? 0 }
  })
  return pos
}
