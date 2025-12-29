import type { TGraphDoc, TGraphState } from '../graphSchema'
import type { TTypographConfig } from '../config'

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
