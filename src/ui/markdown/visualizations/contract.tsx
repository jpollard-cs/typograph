import { createElement } from 'react'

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
}: MarkdownVisualizationPluginDefinition<Model, Failure>): RegisteredMarkdownVisualizationPlugin {
  return {
    id,
    label,
    languages,
    decode,
    async loadRenderer() {
      const { default: TypedRenderer } = await loadRenderer()
      const Renderer = ({
        model,
        shareBlock,
        allowFullscreen,
      }: MarkdownVisualizationRendererProps<unknown>) =>
        createElement(TypedRenderer, {
          model: model as Model,
          shareBlock,
          allowFullscreen,
        })
      Renderer.displayName = `${label.replace(/\s+/g, '')}RendererAdapter`
      return { default: Renderer }
    },
  }
}
