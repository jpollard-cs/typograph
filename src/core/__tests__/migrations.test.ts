import { describe, expect, it } from 'vitest'

import { migrateToDoc } from '../migrations'

describe('migrateToDoc', () => {
  it('normalizes legacy style.themeScope into themeStyles for full docs', () => {
    const raw = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Scoped Style',
      theme: 'dark',
      snapshot: { nodes: [], edges: [] },
      events: [],
      configuration: {
        nodeTypes: [
          {
            type: 'service',
            label: 'Service',
            style: {
              bgColor: '#111827',
              textColor: '#f9fafb',
              themeScope: 'dark',
            },
          },
        ],
      },
    }

    const migrated = migrateToDoc(raw)
    const typeDef = migrated.configuration?.nodeTypes?.[0]

    expect(typeDef?.style).toBeUndefined()
    expect(typeDef?.themeStyles?.dark).toEqual(
      expect.objectContaining({
        bgColor: '#111827',
        textColor: '#f9fafb',
      })
    )
  })

  it('normalizes legacy style.themeScope in v0 snapshot documents', () => {
    const raw = {
      version: '0.9.0',
      title: 'V0 Scoped Style',
      theme: 'dark',
      snapshot: {
        nodes: [],
        edges: [],
      },
      configuration: {
        nodeTypes: [
          {
            type: 'service',
            label: 'Service',
            style: {
              bgColor: '#0f172a',
              textColor: '#e2e8f0',
              themeScope: 'dark',
            },
          },
        ],
      },
    }

    const migrated = migrateToDoc(raw)
    const typeDef = migrated.configuration?.nodeTypes?.[0]

    expect(typeDef?.style).toBeUndefined()
    expect(typeDef?.themeStyles?.dark).toEqual(
      expect.objectContaining({
        bgColor: '#0f172a',
        textColor: '#e2e8f0',
      })
    )
  })
})
