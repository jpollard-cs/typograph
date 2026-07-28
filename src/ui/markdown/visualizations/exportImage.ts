import { resolveExportScale, rasterizeElementToPng } from '../../utils/exportMedia'

/**
 * Hover / assistive help for visualization PNG export actions.
 * Plugins may override; core falls back to these defaults.
 */
export interface MarkdownVisualizationExportHelpText {
  readonly downloadPng: string
  readonly copyPng: string
}

export const DEFAULT_VISUALIZATION_EXPORT_HELP_TEXT: MarkdownVisualizationExportHelpText = {
  downloadPng: 'Download PNG',
  copyPng: 'Copy PNG to clipboard',
}

/**
 * Optional image-export surface for markdown visualization plugins.
 *
 * Core UI resolves help text and PNG blobs through this API so chart-specific
 * assumptions (legend, data table export, etc.) stay in the plugin.
 */
export interface MarkdownVisualizationImageExport {
  readonly helpText?: Partial<MarkdownVisualizationExportHelpText>
  /**
   * Filter cloned DOM nodes during PNG rasterization. Defaults to
   * `shouldIncludeVisualizationExportNode`.
   */
  readonly shouldIncludeExportNode?: (node: Node) => boolean
  /**
   * Select the DOM subtree to rasterize. Defaults to `[data-viz-export-root]`
   * under the host, or the host itself when it carries that attribute.
   */
  readonly resolveCaptureRoot?: (host: HTMLElement) => HTMLElement | null
  /**
   * Custom PNG builder. When omitted, core rasterizes `resolveCaptureRoot` via
   * `rasterizeElementToPng` (canvas bitmaps are preserved).
   */
  readonly exportPngBlob?: (request: {
    readonly host: HTMLElement
    readonly scale: number
  }) => Promise<Blob>
  /** Solid fill behind transparent regions of the capture. */
  readonly background?: string
}

export function resolveVisualizationExportHelpText(
  exportImage?: MarkdownVisualizationImageExport | null
): MarkdownVisualizationExportHelpText {
  return {
    downloadPng:
      exportImage?.helpText?.downloadPng ?? DEFAULT_VISUALIZATION_EXPORT_HELP_TEXT.downloadPng,
    copyPng: exportImage?.helpText?.copyPng ?? DEFAULT_VISUALIZATION_EXPORT_HELP_TEXT.copyPng,
  }
}

export function resolveVisualizationCaptureRoot({
  host,
  exportImage,
}: {
  readonly host: HTMLElement
  readonly exportImage?: MarkdownVisualizationImageExport | null
}): HTMLElement | null {
  if (exportImage?.resolveCaptureRoot) {
    return exportImage.resolveCaptureRoot(host)
  }
  if (host.matches('[data-viz-export-root]')) return host
  const nested = host.querySelector('[data-viz-export-root]')
  return nested instanceof HTMLElement ? nested : null
}

/** Default DOM filter: drop explicit ignores and collapsed disclosure bodies. */
export function shouldIncludeVisualizationExportNode(node: Node): boolean {
  if (!(node instanceof Element)) return true
  if (node.hasAttribute('data-export-ignore')) return false
  if (node instanceof HTMLDetailsElement && !node.open) return false
  return true
}

export async function buildVisualizationPngBlob({
  host,
  exportImage,
  scale = resolveExportScale(),
}: {
  readonly host: HTMLElement
  readonly exportImage?: MarkdownVisualizationImageExport | null
  readonly scale?: number
}): Promise<Blob> {
  if (exportImage?.exportPngBlob) {
    return exportImage.exportPngBlob({ host, scale })
  }

  const root = resolveVisualizationCaptureRoot({ host, exportImage })
  if (!root) {
    throw new Error('Visualization export root was not found.')
  }

  return rasterizeElementToPng(root, {
    background: exportImage?.background,
    filter: exportImage?.shouldIncludeExportNode ?? shouldIncludeVisualizationExportNode,
    scale,
  })
}
