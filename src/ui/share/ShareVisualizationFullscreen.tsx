import { useMemo } from 'react'

import { CopyVisualizationShareLinkButton } from './CopyVisualizationShareLinkButton'
import { formatBlockSelector, type ShareFocusLanguage } from '../../core/share'
import { markdownVisualizationRegistry } from '../markdown/visualizations/builtinRegistry'
import { MarkdownVisualizationBlock } from '../markdown/visualizations/MarkdownVisualizationBlock'
import { VisualizationFullscreenModal } from '../markdown/visualizations/VisualizationFullscreenModal'
import { MermaidDiagram } from '../MermaidDiagram'

import type { TMermaidTheme } from '../../core/graphSchema'

export interface ShareVisualizationFullscreenRequest {
  readonly language: ShareFocusLanguage
  readonly source: string
  readonly shareBlock: string
}

export function buildShareVisualizationFullscreenRequest(options: {
  readonly language: ShareFocusLanguage
  readonly index: number
  readonly source: string
}): ShareVisualizationFullscreenRequest {
  return {
    language: options.language,
    source: options.source,
    shareBlock: formatBlockSelector({ language: options.language, index: options.index }),
  }
}

function chartTitleFromSource(source: string): string {
  try {
    const parsed = JSON.parse(source) as { title?: unknown }
    if (typeof parsed.title === 'string' && parsed.title.trim()) return parsed.title.trim()
  } catch {
    // ignore — fall through to default title
  }
  return 'Chart Preview'
}

export function ShareVisualizationFullscreen({
  request,
  mermaidTheme,
  mermaidThemeVariables,
  mermaidDarkMode,
  onClose,
}: {
  readonly request: ShareVisualizationFullscreenRequest
  readonly mermaidTheme: TMermaidTheme
  readonly mermaidThemeVariables?: Record<string, string>
  readonly mermaidDarkMode?: boolean
  readonly onClose: () => void
}) {
  const isMermaid = request.language === 'mermaid'
  const title = useMemo(
    () => (isMermaid ? 'Mermaid Preview' : chartTitleFromSource(request.source)),
    [isMermaid, request.source]
  )
  const ariaLabel = isMermaid ? 'Mermaid fullscreen preview' : 'Chart fullscreen preview'
  const chartPlugin = markdownVisualizationRegistry.findByLanguage('typograph-chart')

  return (
    <VisualizationFullscreenModal
      open
      title={title}
      ariaLabel={ariaLabel}
      onClose={onClose}
      headerActions={
        <CopyVisualizationShareLinkButton
          className="viz-fullscreen-action-btn mermaid-fullscreen-action-btn"
          block={request.shareBlock}
          visualizationLabel={title}
          variant="text"
        />
      }
    >
      {isMermaid ? (
        <MermaidDiagram
          code={request.source}
          className="mermaid-render-area"
          theme={mermaidTheme}
          themeVariables={mermaidThemeVariables}
          darkMode={mermaidDarkMode}
          allowFullscreen={false}
          fitMode="fill"
          shareBlock={request.shareBlock}
        />
      ) : chartPlugin ? (
        <div className="viz-fullscreen-chart-host">
          <MarkdownVisualizationBlock
            plugin={chartPlugin}
            language="typograph-chart"
            source={request.source}
            shareBlock={request.shareBlock}
            allowFullscreen={false}
          />
        </div>
      ) : (
        <div className="markdown-visualization-error" role="alert">
          Chart plugin unavailable.
        </div>
      )}
    </VisualizationFullscreenModal>
  )
}
