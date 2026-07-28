import { createElement } from 'react'

import type { MarkdownVisualizationImageExport } from './exportImage'
import type { UseCaseResult } from '../../../shared/application/result'
import type { ComponentType } from 'react'

export interface MarkdownVisualizationFailure {
  readonly code: string
  readonly message: string
  readonly hint: string
  readonly path?: string
  readonly line?: number
  readonly column?: number
}

export interface MarkdownVisualizationRendererProps<Model> {
  readonly model: Model
  /** Plugin-declared image export hooks / help text, when the plugin provides them. */
  readonly exportImage?: MarkdownVisualizationImageExport
  /** Canonical share block selector (`typograph-chart:N`) when authoring focused links. */
  readonly shareBlock?: string | null
  /** Show or hide the fullscreen popout entry point (default true). */
  readonly allowFullscreen?: boolean
}

export interface MarkdownVisualizationPluginDefinition<
  Model,
  Failure extends MarkdownVisualizationFailure,
> {
  readonly id: string
  readonly label: string
  readonly languages: readonly string[]
  readonly decode: (request: {
    readonly source: string
    readonly language: string
  }) => UseCaseResult<Model, Failure>
  readonly loadRenderer: () => Promise<{
    readonly default: ComponentType<MarkdownVisualizationRendererProps<Model>>
  }>
  /**
   * Optional PNG copy/download surface. Core UI should prefer these hooks over
   * hardcoding visualization-specific export behavior.
   */
  readonly exportImage?: MarkdownVisualizationImageExport
}

export interface RegisteredMarkdownVisualizationPlugin {
  readonly id: string
  readonly label: string
  readonly languages: readonly string[]
  readonly decode: (request: {
    readonly source: string
    readonly language: string
  }) => UseCaseResult<unknown, MarkdownVisualizationFailure>
  readonly loadRenderer: () => Promise<{
    readonly default: ComponentType<MarkdownVisualizationRendererProps<unknown>>
  }>
  readonly exportImage?: MarkdownVisualizationImageExport
}

export function defineMarkdownVisualizationPlugin<
  Model,
  Failure extends MarkdownVisualizationFailure,
>({
  id,
  label,
  languages,
  decode,
  loadRenderer,
  exportImage,
}: MarkdownVisualizationPluginDefinition<Model, Failure>): RegisteredMarkdownVisualizationPlugin {
  return {
    id,
    label,
    languages,
    decode,
    exportImage,
    async loadRenderer() {
      const { default: TypedRenderer } = await loadRenderer()
      const Renderer = ({
        model,
        shareBlock,
        allowFullscreen,
      }: MarkdownVisualizationRendererProps<unknown>) =>
        createElement(TypedRenderer, {
          model: model as Model,
          exportImage,
          shareBlock,
          allowFullscreen,
        })
      Renderer.displayName = `${label.replace(/\s+/g, '')}RendererAdapter`
      return { default: Renderer }
    },
  }
}
