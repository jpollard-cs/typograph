import { describe, expect, it } from 'vitest'

import { createDocument, parseCanonicalDocument } from '../../../core/document'
import { resolveNodeTypeStyle } from '../../../core/nodeTypeStyles'
import { toViewerElements } from '../toViewerElements'

describe('toViewerElements', () => {
  it('materializes a non-interactive graph with type styles and edge directions', () => {
    const document = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      theme: 'tron-music',
      configuration: {
        nodeTypes: [
          {
            type: '@acme/platform/service',
            label: 'Service',
            style: { bgColor: '#ffffff', textColor: '#111111', shape: 'card' },
          },
        ],
      },
      snapshot: {
        nodes: [
          {
            id: 'service-a',
            type: 'box',
            label: 'Service A',
            position: { x: 0, y: 0 },
            data: { kind: '@acme/platform/service' },
          },
          {
            id: 'service-b',
            type: 'box',
            label: 'Service B',
            position: { x: 200, y: 0 },
            data: { kind: '@acme/platform/service' },
          },
        ],
        edges: [
          {
            id: 'edge-a-b',
            source: 'service-a',
            target: 'service-b',
            label: 'calls',
            style: { arrowDirection: 'both', animated: false, dashed: true },
          },
        ],
      },
    })

    expect(document.configuration.nodeTypes).toEqual([
      expect.objectContaining({
        type: '@acme/platform/service',
        label: 'Service',
        style: expect.objectContaining({
          bgColor: '#ffffff',
          textColor: '#111111',
          shape: 'card',
        }),
      }),
    ])
    expect(document.configuration.nodeTypes?.[0]?.style?.themeScope).toBeUndefined()
    expect(
      resolveNodeTypeStyle(
        document.configuration.nodeTypes,
        '@acme/platform/service',
        document.theme ?? 'neutral'
      )
    ).toMatchObject({ bgColor: '#ffffff', textColor: '#111111', shape: 'card' })
    const result = toViewerElements(document)

    expect(result.nodes).toHaveLength(2)
    expect(result.nodes[0]).toMatchObject({
      draggable: false,
      selected: false,
      data: {
        kind: '@acme/platform/service',
        label: 'Service A',
        readOnly: true,
        bgColor: '#ffffff',
        textColor: '#111111',
      },
    })
    expect(result.edges[0]).toMatchObject({
      animated: false,
      data: { arrowDirection: 'both', readOnly: true },
      style: { strokeDasharray: '6 4' },
    })
    expect(result.edges[0].markerStart).toBeDefined()
    expect(result.edges[0].markerEnd).toBeDefined()
  })

  it('drops invalid and cyclic parent relationships', () => {
    const document = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: {
        nodes: [
          {
            id: 'a',
            type: 'group',
            label: 'A',
            parentId: 'b',
            position: { x: 0, y: 0 },
            data: {},
          },
          {
            id: 'b',
            type: 'group',
            label: 'B',
            parentId: 'a',
            position: { x: 0, y: 0 },
            data: {},
          },
          {
            id: 'orphan',
            type: 'box',
            label: 'Orphan',
            parentId: 'missing',
            position: { x: 0, y: 0 },
            data: {},
          },
        ],
        edges: [],
      },
    })

    const result = toViewerElements(document)

    expect(result.nodes.map((node) => node.parentId)).toEqual([undefined, undefined, undefined])
    expect(result.nodes.map((node) => node.data.nestingDepth)).toEqual([0, 0, 0])
  })
})
