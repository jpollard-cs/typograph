import { failure, success, type UseCaseResult } from '../../../shared/application/result'

import type { RegisteredMarkdownVisualizationPlugin } from './contract'

const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/
const LANGUAGE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/

export type MarkdownVisualizationRegistrationFailure =
  | {
      readonly code: 'invalid-plugin-id'
      readonly pluginId: string
      readonly message: string
    }
  | {
      readonly code: 'missing-language'
      readonly pluginId: string
      readonly message: string
    }
  | {
      readonly code: 'invalid-language'
      readonly pluginId: string
      readonly language: string
      readonly message: string
    }
  | {
      readonly code: 'duplicate-plugin-id'
      readonly pluginId: string
      readonly message: string
    }
  | {
      readonly code: 'duplicate-language'
      readonly language: string
      readonly existingPluginId: string
      readonly incomingPluginId: string
      readonly message: string
    }

function normalizeLanguage(language: string): string {
  return language.trim().toLowerCase()
}

export class MarkdownVisualizationRegistry {
  private readonly pluginsById = new Map<string, RegisteredMarkdownVisualizationPlugin>()
  private readonly pluginsByLanguage = new Map<string, RegisteredMarkdownVisualizationPlugin>()

  register(
    plugin: RegisteredMarkdownVisualizationPlugin
  ): UseCaseResult<void, MarkdownVisualizationRegistrationFailure> {
    if (!PLUGIN_ID_PATTERN.test(plugin.id)) {
      return failure({
        code: 'invalid-plugin-id',
        pluginId: plugin.id,
        message: `Visualization plugin ID "${plugin.id}" is invalid.`,
      })
    }

    if (this.pluginsById.has(plugin.id)) {
      return failure({
        code: 'duplicate-plugin-id',
        pluginId: plugin.id,
        message: `Visualization plugin ID "${plugin.id}" is already registered.`,
      })
    }

    if (plugin.languages.length === 0) {
      return failure({
        code: 'missing-language',
        pluginId: plugin.id,
        message: `Visualization plugin "${plugin.id}" must claim at least one fenced-code language.`,
      })
    }

    const languages = Array.from(new Set(plugin.languages.map(normalizeLanguage)))
    for (const language of languages) {
      if (!LANGUAGE_PATTERN.test(language)) {
        return failure({
          code: 'invalid-language',
          pluginId: plugin.id,
          language,
          message: `Visualization language "${language}" is invalid.`,
        })
      }

      const existing = this.pluginsByLanguage.get(language)
      if (existing) {
        return failure({
          code: 'duplicate-language',
          language,
          existingPluginId: existing.id,
          incomingPluginId: plugin.id,
          message: `Visualization language "${language}" is already owned by "${existing.id}".`,
        })
      }
    }

    this.pluginsById.set(plugin.id, plugin)
    for (const language of languages) {
      this.pluginsByLanguage.set(language, plugin)
    }
    return success(undefined)
  }

  findByLanguage(language: string): RegisteredMarkdownVisualizationPlugin | undefined {
    return this.pluginsByLanguage.get(normalizeLanguage(language))
  }

  getAll(): readonly RegisteredMarkdownVisualizationPlugin[] {
    return Array.from(this.pluginsById.values())
  }
}

export function createMarkdownVisualizationRegistry({
  plugins,
}: {
  plugins: readonly RegisteredMarkdownVisualizationPlugin[]
}): UseCaseResult<MarkdownVisualizationRegistry, MarkdownVisualizationRegistrationFailure> {
  const registry = new MarkdownVisualizationRegistry()
  for (const plugin of plugins) {
    const registered = registry.register(plugin)
    if (!registered.ok) return registered
  }
  return success(registry)
}
