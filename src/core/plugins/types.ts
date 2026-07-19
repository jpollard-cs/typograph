import type { TTypographConfig } from '../config'
import type { TGraphDoc, TGraphState, TMermaidTheme, TTheme } from '../graphSchema'

/**
 * Plugin interface for exporting diagrams to different formats
 */
export interface IExportPlugin {
  /** Format identifier (e.g., 'json', 'html', 'snapshot') */
  format: string

  /** Human-readable description of the format */
  description: string

  /** Menu display text (e.g., 'Export JSON', 'Export as Mermaid') */
  menuLabel: string

  /** File extension for the exported format (e.g., '.json', '.html') */
  extension: string

  /** Export a diagram to the specified format */
  export(doc: TGraphDoc, config: TTypographConfig): Promise<string>
}

/**
 * Plugin interface for importing diagrams from different formats
 */
export interface IImportPlugin {
  /** Format identifier (e.g., 'json') */
  format: string

  /** Human-readable description of the format */
  description: string

  /** Menu display text (e.g., 'Import JSON', 'Import Mermaid') */
  menuLabel: string

  /** File extensions this importer can handle (e.g., ['.json']) */
  extensions: string[]

  /** Import a diagram from the specified format */
  import(content: string): Promise<TGraphDoc>
}

/**
 * Plugin interface for node actions (future extensibility)
 */
export interface INodeActionPlugin {
  /** Action identifier */
  id: string

  /** Human-readable label */
  label: string

  /** Execute the action on a node */
  execute(nodeId: string, state: TGraphState): Promise<void>
}

/**
 * Plugin interface for code generation (future extensibility)
 */
export interface ICodeGeneratorPlugin {
  /** Generator identifier */
  id: string

  /** Target language or framework */
  target: string

  /** Generate code from the diagram */
  generate(doc: TGraphDoc): Promise<string>
}

/**
 * Plugin interface for formatting markdown fenced code blocks
 */
export interface ICodeBlockFormatterPlugin {
  /** Formatter identifier */
  id: string

  /** Human-readable label */
  label: string

  /** Supported language aliases (e.g. ['json', 'js', 'ts']) */
  languages: string[]

  /** Optional custom matcher when language aliases need additional logic */
  canFormat?: (language: string) => boolean

  /** Return formatted source for the given code block */
  format(source: string, context: { language: string }): Promise<string>
}

/**
 * Plugin interface for theme registration
 */
export interface INodeStyleTokens {
  bgColor: string
  textColor: string
  borderColor?: string
}

export type TAdmonitionKind = 'note' | 'tip' | 'info' | 'warning' | 'danger' | 'caution'

export interface IAdmonitionStyleTokens {
  bg: string
  border: string
  text: string
  title: string
}

export type IThemeAdmonitionTokens = Record<TAdmonitionKind, IAdmonitionStyleTokens>

export type IThemeChartSeriesTokens = readonly [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
]

export interface IThemeColorTokens {
  /** Background color for the canvas */
  bg: string
  /** Subtle background for hover states */
  bgSubtle: string
  /** Panel background color */
  panel: string
  /** Primary text color */
  ink: string
  /** Muted/secondary text color */
  muted: string
  /** Border color */
  border: string
  /** Accent color for interactive elements */
  accent: string
  /** Soft accent for backgrounds */
  accentSoft: string
  /** Node text color */
  nodeInk: string
  /** Node muted text color */
  nodeMuted: string
  /** Node background color fallback */
  nodeBg: string
  /** Explicit default for unknown/undefined node kinds */
  defaultNodeStyle: INodeStyleTokens
  /** Explicit default for remote graph reference nodes */
  remoteNodeStyle: INodeStyleTokens
  /** Built-in legacy type colors */
  agent: string
  service: string
  tool: string
  repo: string
  queue: string
  storage: string
  domain: string
  eventbus: string
  /** Button colors */
  buttonBg: string
  buttonInk: string
  /** Ordered palette for data-series visualizations */
  chartSeries: IThemeChartSeriesTokens
  /** Markdown admonition palettes */
  admonitions: IThemeAdmonitionTokens
}

export interface IThemeMermaidConfig {
  theme: TMermaidTheme
  darkMode: boolean
  themeVariables?: Record<string, string>
}

export interface IThemePlugin {
  /** Theme identifier that maps to TTheme schema values */
  id: TTheme

  /** Human-readable label shown in UI dropdowns */
  label: string

  /** Description for docs/tooling */
  description: string

  /** Optional ordering hint for UI */
  sortOrder?: number

  /** Optional style tokens used by runtime theming */
  colors?: IThemeColorTokens

  /** Optional mermaid defaults for this theme */
  mermaid?: IThemeMermaidConfig
}
