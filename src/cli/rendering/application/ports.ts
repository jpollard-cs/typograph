import type { UseCaseResult } from '../../shared/application/result'
import type {
  BrowserSelection,
  MermaidPngBackground,
  RenderMermaidPngFailure,
  TMermaidTheme,
} from '../domain/mermaidPng'

export interface MermaidSource {
  readonly filePath: string
  readonly text: string
}

export interface RenderedMermaidPng {
  readonly bytes: Uint8Array
  readonly height: number
  readonly layoutEngine: 'elk' | 'mermaid'
  readonly width: number
}

export interface MermaidSourceReader {
  read(request: {
    filePath: string
  }): Promise<UseCaseResult<MermaidSource, RenderMermaidPngFailure>>
}

export interface MermaidPngRenderer {
  render(request: {
    background: MermaidPngBackground
    browser: BrowserSelection
    scale: number
    source: MermaidSource
    theme: TMermaidTheme
  }): Promise<UseCaseResult<RenderedMermaidPng, RenderMermaidPngFailure>>
}

export interface MermaidPngRepository {
  checkCanCreate(request: {
    filePath: string
  }): Promise<UseCaseResult<{ readonly filePath: string }, RenderMermaidPngFailure>>
  create(request: {
    bytes: Uint8Array
    filePath: string
  }): Promise<UseCaseResult<{ readonly filePath: string }, RenderMermaidPngFailure>>
}

export interface MermaidPngRenderingDependencies {
  readonly images: MermaidPngRepository
  readonly renderer: MermaidPngRenderer
  readonly sources: MermaidSourceReader
}
