import { describe, expect, it } from 'vitest'

import { success } from '../../../../shared/application/result'
import { defineMarkdownVisualizationPlugin } from '../contract'
import { MarkdownVisualizationRegistry } from '../registry'

function plugin({ id, languages }: { id: string; languages: readonly string[] }) {
  return defineMarkdownVisualizationPlugin({
    id,
    label: id,
    languages,
    decode: () => success({ value: 1 }),
    loadRenderer: () => Promise.resolve({ default: () => null }),
  })
}

describe('MarkdownVisualizationRegistry', () => {
  it('resolves normalized fenced-block languages', () => {
    const registry = new MarkdownVisualizationRegistry()
    const chart = plugin({ id: 'acme.chart', languages: ['Typograph-Chart'] })

    expect(registry.register(chart)).toEqual({ ok: true, value: undefined })
    expect(registry.findByLanguage(' typograph-chart ')).toBe(chart)
  })

  it('returns duplicate plugin IDs as data', () => {
    const registry = new MarkdownVisualizationRegistry()
    registry.register(plugin({ id: 'acme.chart', languages: ['acme-chart'] }))

    expect(
      registry.register(plugin({ id: 'acme.chart', languages: ['acme-other-chart'] }))
    ).toMatchObject({
      ok: false,
      error: { code: 'duplicate-plugin-id', pluginId: 'acme.chart' },
    })
  })

  it('rejects plugins without a fenced-block language', () => {
    const registry = new MarkdownVisualizationRegistry()

    expect(registry.register(plugin({ id: 'acme.chart', languages: [] }))).toMatchObject({
      ok: false,
      error: { code: 'missing-language', pluginId: 'acme.chart' },
    })
    expect(registry.getAll()).toEqual([])
  })

  it('keeps registration atomic when one language is already owned', () => {
    const registry = new MarkdownVisualizationRegistry()
    registry.register(plugin({ id: 'acme.chart', languages: ['shared-chart'] }))

    const result = registry.register(
      plugin({ id: 'another.chart', languages: ['new-chart', 'shared-chart'] })
    )

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'duplicate-language',
        language: 'shared-chart',
        existingPluginId: 'acme.chart',
        incomingPluginId: 'another.chart',
      },
    })
    expect(registry.findByLanguage('new-chart')).toBeUndefined()
  })

  it('rejects language aliases that cannot be fenced-code identifiers', () => {
    const registry = new MarkdownVisualizationRegistry()

    expect(
      registry.register(plugin({ id: 'acme.chart', languages: ['chart with spaces'] }))
    ).toMatchObject({
      ok: false,
      error: { code: 'invalid-language', language: 'chart with spaces' },
    })
  })
})
