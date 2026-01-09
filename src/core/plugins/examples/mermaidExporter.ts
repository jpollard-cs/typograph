import type { TTypographConfig } from '../../config'
import type { TGraphDoc, TGraphNode, TGraphEdge } from '../../graphSchema'
import type { IExportPlugin } from '../types'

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

  export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    const nodes = doc.snapshot.nodes
    const edges = doc.snapshot.edges

    // Start with flowchart declaration
    let mermaid = 'flowchart TD\n'

    // Add title as comment
    if (doc.title) {
      mermaid += `  %% ${this.sanitizeComment(doc.title)}\n\n`
    }

    // Organize nodes by parentId
    const nodesByParent = new Map<string | undefined, TGraphNode[]>()
    // Initialize with undefined key for root nodes
    nodesByParent.set(undefined, [])

    nodes.forEach((node) => {
      const parentId = node.parentId || undefined
      if (!nodesByParent.has(parentId)) {
        nodesByParent.set(parentId, [])
      }
      nodesByParent.get(parentId)!.push(node)
    })

    // Recursive function to render nodes
    const renderNodes = (parentId: string | undefined, indentLevel: number): string => {
      let output = ''
      const indent = '  '.repeat(indentLevel)
      const currentLevelNodes = nodesByParent.get(parentId) || []

      currentLevelNodes.forEach((node) => {
        // Check if this node acts as a group (has children)
        const nodeChildren = nodesByParent.get(node.id)
        const isGroup = nodeChildren && nodeChildren.length > 0

        if (isGroup) {
          // Render as subgraph
          output += `${indent}subgraph ${node.id} ["${this.sanitizeLabel(node.label)}"]\n`
          // Optional: styling for subgraphs could go here if Mermaid supported it nicely inline
          // Recursively render children
          output += renderNodes(node.id, indentLevel + 1)
          output += `${indent}end\n`
        } else {
          // Render as standard node
          const nodeDeclaration = this.formatNode(node)
          output += `${indent}${nodeDeclaration}\n`
        }
      })

      return output
    }

    // Start rendering from root (undefined parent)
    mermaid += renderNodes(undefined, 1)

    if (nodes.length > 0 && edges.length > 0) {
      mermaid += '\n'
    }

    // Export edges
    edges.forEach((edge) => {
      const edgeDeclaration = this.formatEdge(edge)
      mermaid += `  ${edgeDeclaration}\n`
    })

    return Promise.resolve(mermaid)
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
    // Default to 'to-target' if not specified
    const direction = edge.style?.arrowDirection ?? 'to-target'

    let arrow = ''

    if (isDashed) {
      switch (direction) {
        case 'to-source':
          arrow = '<-.-'
          break
        case 'both':
          arrow = '<-.->'
          break
        case 'none':
          arrow = '-.-'
          break
        case 'to-target':
        default:
          arrow = '-.->'
          break
      }
    } else {
      switch (direction) {
        case 'to-source':
          arrow = '<--'
          break
        case 'both':
          arrow = '<-->'
          break
        case 'none':
          arrow = '---'
          break
        case 'to-target':
        default:
          arrow = '-->'
          break
      }
    }

    if (edge.label) {
      const sanitizedLabel = this.sanitizeLabel(edge.label)
      return `${edge.source} ${arrow}|"${sanitizedLabel}"| ${edge.target}`
    }

    return `${edge.source} ${arrow} ${edge.target}`
  }

  /**
   * Map node types to Mermaid shapes
   */
  private getNodeShape(type: string): { open: string; close: string } {
    const shapes: Record<string, { open: string; close: string }> = {
      service: { open: '[', close: ']' }, // Rectangle
      agent: { open: '[', close: ']' }, // Rectangle
      database: { open: '[(', close: ')]' }, // Cylinder
      storage: { open: '[(', close: ')]' }, // Cylinder
      queue: { open: '([', close: '])' }, // Stadium
      eventbus: { open: '([', close: '])' }, // Stadium
      domain: { open: '{{', close: '}}' }, // Hexagon
      tool: { open: '>', close: ']' }, // Asymmetric
      repo: { open: '[/', close: '/]' }, // Trapezoid
    }
    return shapes[type] || { open: '[', close: ']' }
  }

  /**
   * Sanitize text for use in Mermaid labels
   */
  private sanitizeLabel(text: string): string {
    // Escape quotes and remove newlines
    return text.replace(/"/g, '#quot;').replace(/\n/g, ' ').replace(/\r/g, '').trim()
  }

  /**
   * Sanitize text for use in Mermaid comments
   */
  private sanitizeComment(text: string): string {
    // Remove newlines from comments
    return text.replace(/\n/g, ' ').replace(/\r/g, '').trim()
  }
}
