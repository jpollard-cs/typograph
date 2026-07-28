import { Component, lazy, Suspense, useMemo } from 'react'

import type {
  MarkdownVisualizationFailure,
  MarkdownVisualizationRendererProps,
  RegisteredMarkdownVisualizationPlugin,
} from './contract'
import type { ComponentType, LazyExoticComponent, ReactNode } from 'react'

const rendererCache = new WeakMap<
  RegisteredMarkdownVisualizationPlugin,
  LazyExoticComponent<ComponentType<MarkdownVisualizationRendererProps<unknown>>>
>()

function rendererFor(plugin: RegisteredMarkdownVisualizationPlugin) {
  const cached = rendererCache.get(plugin)
  if (cached) return cached
  const renderer = lazy(plugin.loadRenderer)
  rendererCache.set(plugin, renderer)
  return renderer
}

function diagnosticLocation(error: MarkdownVisualizationFailure): string | undefined {
  if (error.path) return error.path
  if (!error.line) return undefined
  return error.column ? `line ${error.line}, column ${error.column}` : `line ${error.line}`
}

function VisualizationFailure({
  pluginLabel,
  error,
}: {
  pluginLabel: string
  error: MarkdownVisualizationFailure
}) {
  const location = diagnosticLocation(error)
  return (
    <div className="markdown-visualization-error" role="alert">
      <strong>{pluginLabel} could not be rendered</strong>
      <span>
        {location ? `${location}: ` : ''}
        {error.message}
      </span>
      <span>{error.hint}</span>
      <code>{error.code}</code>
    </div>
  )
}

interface VisualizationErrorBoundaryProps {
  readonly pluginLabel: string
  readonly resetKey: string
  readonly children: ReactNode
}

interface VisualizationErrorBoundaryState {
  readonly error: Error | null
}

class VisualizationErrorBoundary extends Component<
  VisualizationErrorBoundaryProps,
  VisualizationErrorBoundaryState
> {
  state: VisualizationErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): VisualizationErrorBoundaryState {
    return { error }
  }

  componentDidUpdate(previous: VisualizationErrorBoundaryProps): void {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  render() {
    if (this.state.error) {
      return (
        <VisualizationFailure
          pluginLabel={this.props.pluginLabel}
          error={{
            code: 'renderer-unavailable',
            message: this.state.error.message,
            hint: 'Reload the document. If the problem continues, verify this runtime includes the required plugin.',
          }}
        />
      )
    }
    return this.props.children
  }
}

export function MarkdownVisualizationBlock({
  plugin,
  language,
  source,
  shareBlock = null,
  allowFullscreen = true,
}: {
  plugin: RegisteredMarkdownVisualizationPlugin
  language: string
  source: string
  shareBlock?: string | null
  allowFullscreen?: boolean
}) {
  const decoded = useMemo(() => plugin.decode({ language, source }), [language, plugin, source])

  if (!decoded.ok) {
    return <VisualizationFailure pluginLabel={plugin.label} error={decoded.error} />
  }

  const Renderer = rendererFor(plugin)
  return (
    <VisualizationErrorBoundary pluginLabel={plugin.label} resetKey={source}>
      <Suspense
        fallback={
          <div className="markdown-visualization-loading" role="status">
            Loading {plugin.label.toLowerCase()}…
          </div>
        }
      >
        <Renderer model={decoded.value} shareBlock={shareBlock} allowFullscreen={allowFullscreen} />
      </Suspense>
    </VisualizationErrorBoundary>
  )
}
