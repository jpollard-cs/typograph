import type { TMermaidTheme } from '../../../core/graphSchema'
import type { MermaidErrorDiagnostic } from '../../../core/mermaid/errorDiagnostics'
import type { MermaidPngBackground } from '../../../core/mermaid/rasterizePng'

export const MERMAID_PNG_SCALE_MIN = 1
export const MERMAID_PNG_SCALE_MAX = 4
export const MERMAID_PNG_THEMES = ['default', 'dark', 'forest', 'neutral', 'base'] as const

export type BrowserSelection =
  { readonly kind: 'auto' } | { readonly kind: 'explicit'; readonly filePath: string }

export interface RenderMermaidPngRequest {
  readonly background: MermaidPngBackground
  readonly browser: BrowserSelection
  readonly outputFile: string
  readonly scale: number
  readonly sourceFile: string
  readonly theme: TMermaidTheme
}

export interface RenderMermaidPngSuccess {
  readonly bytes: number
  readonly height: number
  readonly layoutEngine: 'elk' | 'mermaid'
  readonly outputFile: string
  readonly scale: number
  readonly sourceFile: string
  readonly theme: TMermaidTheme
  readonly width: number
}

type SourceFailureCode =
  | 'source-not-found'
  | 'source-not-readable'
  | 'source-too-large'
  | 'source-invalid-utf8'
  | 'source-empty'

type OutputFailureCode = 'output-exists' | 'output-not-writable'

export type RenderMermaidPngFailure =
  | { readonly code: SourceFailureCode; readonly filePath: string; readonly message: string }
  | { readonly code: OutputFailureCode; readonly filePath: string; readonly message: string }
  | { readonly code: 'browser-not-found' | 'browser-launch-failed'; readonly message: string }
  | { readonly code: 'render-timeout'; readonly message: string }
  | {
      readonly code: 'mermaid-invalid'
      readonly diagnostic: MermaidErrorDiagnostic
      readonly filePath: string
      readonly message: string
    }
  | { readonly code: 'elk-layout-unavailable'; readonly message: string }
  | { readonly code: 'image-too-large' | 'rasterization-failed'; readonly message: string }

export type { MermaidPngBackground, TMermaidTheme }
