import type { TMermaidTheme } from '../core/graphSchema'
import type { Node, Edge } from '@xyflow/react'

/**
 * Data shape for BoxNode component
 */
export interface BoxNodeData {
  label: string
  kind: string
  description?: string
  bgColor?: string
  textColor?: string
  customBgColor?: string
  customTextColor?: string
  expanded?: boolean

  // Callbacks (not serialized, set at runtime)
  addNeighbor?: (kind: string, fromId: string, side: 'left' | 'right' | 'top' | 'bottom') => void
  onDeleteNode?: (nodeId: string) => void
  onOpenDetails?: (id: string) => void
  onStartLinkMode?: (nodeId: string) => void
  onLinkModeTap?: (nodeId: string) => void
  onToggleExpand?: (id: string, expanded: boolean) => void

  // UI state (not serialized)
  linkMode?: boolean
  isLinkModeFirstNode?: boolean
  availableTypes?: Array<{ type: string; label: string; icon?: string }>
  mermaidTheme?: TMermaidTheme
  mermaidThemeVariables?: Record<string, string>

  // Allow additional properties for compatibility
  [key: string]: unknown
}

/**
 * Typed React Flow node for Typograph
 */
export type AppNode = Node<BoxNodeData, 'box'>

/**
 * Edge data shape
 */
export interface AppEdgeData {
  label?: string
  // Allow additional properties for compatibility
  [key: string]: unknown
}

/**
 * Typed React Flow edge for Typograph
 */
export type AppEdge = Edge<AppEdgeData>
