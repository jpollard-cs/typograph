import type { IExportPlugin } from '../types'
import type { TGraphDoc, TGraphNode, TGraphEdge } from '../../graphSchema'
import type { TTypographConfig } from '../../config'

/**
 * EXAMPLE PLUGIN: Mermaid Export
 * 
 * This is an example plugin demonstrating how to create a custom export plugin.
 * It exports Typograph diagrams to Mermaid flowchart format.
 * 
 * Note: This plugin uses hardcoded node type mappings which may not match
 * your domain-specific node types. Use this as a template and customize
 * the node type mappings for your specific use case.
 * 
 * To use this plugin in your application:
 * ```typescript
 * import { pluginRegistry, MermaidExportPlugin } from './core/plugins'
 * pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
 * ```
 */
export class MermaidExportPlugin implements IExportPlugin {
  format = 'mermaid'
  description = 'Mermaid flowchart diagram'
  menuLabel = 'Export as Mermaid'
  extension = '.mmd'

  async export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    const nodes = doc.snapshot.nodes
    const edges = doc.snapshot.edges
    
    // Start with flowchart declaration
    let mermaid = 'flowchart TD\n'
    
    // Add title as comment
    if (doc.title) {
      mermaid += `  %% ${this.sanitizeComment(doc.title)}\n\n`
    }
    
    // Export nodes with appropriate shapes based on type
    nodes.forEach(node => {
      const nodeDeclaration = this.formatNode(node)
      mermaid += `  ${nodeDeclaration}\n`
    })
    
    if (nodes.length > 0 && edges.length > 0) {
      mermaid += '\n'
    }
    
    // Export edges
    edges.forEach(edge => {
      const edgeDeclaration = this.formatEdge(edge)
      mermaid += `  ${edgeDeclaration}\n`
    })
    
    return mermaid
  }
  
  /**
   * Format a node for Mermaid syntax
   */
  private formatNode(node: TGraphNode): string {
    const sanitizedLabel = this.sanitizeLabel(node.label)
    const shape = this.getNodeShape(node.type)
    
    return `${node.id}${shape.open}"${sanitizedLabel}"${shape.close}`
  }
  
  /**
   * Format an edge for Mermaid syntax
   */
  private formatEdge(edge: TGraphEdge): string {
    const isDashed = edge.style?.dashed ?? false
    const arrow = isDashed ? '-.->' : '-->'
    
    if (edge.label) {
      const sanitizedLabel = this.sanitizeLabel(edge.label)
      return `${edge.source} ${arrow}|"${sanitizedLabel}"| ${edge.target}`
    }
    
    return `${edge.source} ${arrow} ${edge.target}`
  }
  
  /**
   * Map node types to Mermaid shapes
   */
  private getNodeShape(type: string): { open: string, close: string } {
    const shapes: Record<string, { open: string, close: string }> = {
      'service': { open: '[', close: ']' },       // Rectangle
      'agent': { open: '[', close: ']' },         // Rectangle
      'database': { open: '[(', close: ')]' },    // Cylinder
      'storage': { open: '[(', close: ')]' },     // Cylinder
      'queue': { open: '([', close: '])' },       // Stadium
      'eventbus': { open: '([', close: '])' },    // Stadium
      'domain': { open: '{{', close: '}}' },      // Hexagon
      'tool': { open: '>', close: ']' },          // Asymmetric
      'repo': { open: '[/', close: '/]' },        // Trapezoid
    }
    return shapes[type] || { open: '[', close: ']' }
  }
  
  /**
   * Sanitize text for use in Mermaid labels
   */
  private sanitizeLabel(text: string): string {
    // Escape quotes and remove newlines
    return text
      .replace(/"/g, '#quot;')
      .replace(/\n/g, ' ')
      .replace(/\r/g, '')
      .trim()
  }
  
  /**
   * Sanitize text for use in Mermaid comments
   */
  private sanitizeComment(text: string): string {
    // Remove newlines from comments
    return text
      .replace(/\n/g, ' ')
      .replace(/\r/g, '')
      .trim()
  }
}
