import { TypographDocumentSchema } from '../../../core/document'

import type { TTypographDocument } from '../../../core/document'
import type { TGraphEdge, TGraphNode } from '../../../core/graphSchema'

export function fixtureNode(id: string, x: number = 0): TGraphNode {
  return {
    data: {},
    id,
    label: id.toUpperCase(),
    position: { x, y: 0 },
    type: 'service',
  }
}

export function fixtureEdge(id: string, source: string, target: string): TGraphEdge {
  return { id, source, target }
}

export function fixtureDocument(
  nodes: TGraphNode[] = [fixtureNode('a'), fixtureNode('b', 100)],
  edges: TGraphEdge[] = [fixtureEdge('a-b', 'a', 'b')]
): TTypographDocument {
  return TypographDocumentSchema.parse({
    configuration: {},
    createdWith: '1.0.0',
    extensions: {},
    kind: 'typograph.document',
    schemaVersion: '2.0.0',
    snapshot: { edges, nodes },
    title: 'Fixture',
  })
}

export function editedDocument(
  source: TTypographDocument,
  edit: (document: TTypographDocument) => void
): TTypographDocument {
  const document = structuredClone(source)
  edit(document)
  return document
}

export const INTEGRITY_A = `sha256-${'A'.repeat(43)}=`
export const INTEGRITY_B = `sha256-${'B'.repeat(43)}=`
export const INTEGRITY_C = `sha256-${'C'.repeat(43)}=`
