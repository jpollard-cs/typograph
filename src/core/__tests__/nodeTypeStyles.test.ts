import { describe, expect, it } from 'vitest'

import { GraphConfigurationSchema } from '../graphSchema'
import { normalizeLegacyScopedNodeTypeStyles, resolveNodeTypeStyle } from '../nodeTypeStyles'

import type { TGraphDoc } from '../graphSchema'

type NodeTypeDefinition = NonNullable<NonNullable<TGraphDoc['configuration']>['nodeTypes']>[number]

describe('nodeTypeStyles', () => {
  it('does not turn a parsed base style into a light-only legacy style', () => {
    const configuration = GraphConfigurationSchema.parse({
      nodeTypes: [
        {
          type: 'service',
          label: 'Service',
          style: { bgColor: '#ffffff' },
        },
      ],
    })

    expect(configuration.nodeTypes?.[0]?.style?.themeScope).toBeUndefined()
    expect(resolveNodeTypeStyle(configuration.nodeTypes, 'service', 'dark')).toEqual({
      bgColor: '#ffffff',
      shape: 'rounded',
    })
  })

  it('merges base style with active theme override', () => {
    const nodeTypes: NodeTypeDefinition[] = [
      {
        type: 'service',
        label: 'Service',
        style: {
          bgColor: '#ffffff',
          textColor: '#111111',
          borderColor: '#cccccc',
        },
        themeStyles: {
          dark: {
            bgColor: '#111827',
            textColor: '#f9fafb',
          },
        },
      },
    ]

    expect(resolveNodeTypeStyle(nodeTypes, 'service', 'dark')).toEqual({
      bgColor: '#111827',
      textColor: '#f9fafb',
      borderColor: '#cccccc',
    })

    expect(resolveNodeTypeStyle(nodeTypes, 'service', 'light')).toEqual({
      bgColor: '#ffffff',
      textColor: '#111111',
      borderColor: '#cccccc',
    })
  })

  it('supports legacy scoped style without applying it to other themes', () => {
    const nodeTypes: NodeTypeDefinition[] = [
      {
        type: 'service',
        label: 'Service',
        style: {
          bgColor: '#020617',
          textColor: '#e2e8f0',
          themeScope: 'dark',
        },
      },
    ]

    expect(resolveNodeTypeStyle(nodeTypes, 'service', 'dark')).toEqual({
      bgColor: '#020617',
      textColor: '#e2e8f0',
    })
    expect(resolveNodeTypeStyle(nodeTypes, 'service', 'light')).toBeUndefined()
  })

  it('resolves separate legacy scoped entries alongside base style entries', () => {
    const nodeTypes: NodeTypeDefinition[] = [
      {
        type: 'service',
        label: 'Service',
        style: {
          bgColor: '#ffffff',
          textColor: '#111111',
        },
      },
      {
        type: 'service',
        label: 'Service',
        style: {
          bgColor: '#111827',
          textColor: '#f9fafb',
          themeScope: 'dark',
        },
      },
    ]

    expect(resolveNodeTypeStyle(nodeTypes, 'service', 'dark')).toEqual({
      bgColor: '#111827',
      textColor: '#f9fafb',
    })
    expect(resolveNodeTypeStyle(nodeTypes, 'service', 'light')).toEqual({
      bgColor: '#ffffff',
      textColor: '#111111',
    })
  })

  it('normalizes legacy scoped styles into themeStyles', () => {
    const nodeTypes: NodeTypeDefinition[] = [
      {
        type: 'service',
        label: 'Service',
        style: {
          bgColor: '#111827',
          textColor: '#f9fafb',
          themeScope: 'dark',
        },
        themeStyles: {
          dark: {
            textColor: '#a78bfa',
          },
        },
      },
    ]

    const normalized = normalizeLegacyScopedNodeTypeStyles(nodeTypes)

    expect(normalized).toEqual([
      {
        type: 'service',
        label: 'Service',
        style: undefined,
        themeStyles: {
          dark: {
            bgColor: '#111827',
            textColor: '#a78bfa',
          },
        },
      },
    ])
  })
})
