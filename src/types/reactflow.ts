import type { TMermaidTheme } from '../core/graphSchema'
import type { Node, Edge } from '@xyflow/react'

/**
 * Data shape for BoxNode component
 *
 * NOTE: This interface includes runtime-only callback functions that are NOT serialized.
 * When persisting to storage, only the serializable fields (label, kind, description, etc.)
 * are saved. Callbacks are injected at runtime during rendering.
 */
export interface BoxNodeData {
  // Serializable fields
  label: string
  kind: string
  description?: string
  descriptionPanelHeight?: number
  bgColor?: string
  textColor?: string
  borderColor?: string
  customBgColor?: string
  customTextColor?: string
  renderBgColor?: string
  renderTextColor?: string
  renderMutedColor?: string
  renderBorderColor?: string
  expanded?: boolean

  // Runtime-only callbacks (NOT serialized, set at runtime)
  addNeighbor?: (kind: string, fromId: string, side: 'left' | 'right' | 'top' | 'bottom') => void
  onDeleteNode?: (nodeId: string) => void
  onOpenDetails?: (id: string) => void
  onStartLinkMode?: (nodeId: string) => void
  onLinkModeTap?: (nodeId: string) => void
  onAddReferencedNeighbor?: (nodeId: string) => void
  onToggleExpand?: (id: string, expanded: boolean) => void

  // Runtime-only UI state (NOT serialized)
  linkMode?: boolean
  isLinkModeFirstNode?: boolean
  availableTypes?: Array<{ type: string; label: string; icon?: string; remoteIcon?: string }>
  quickActionTypeIds?: string[]
  mermaidTheme?: TMermaidTheme
  mermaidThemeVariables?: Record<string, string>
  mermaidDarkMode?: boolean
  remoteIndicatorIcon?: string
  readOnly?: boolean

  // Allow additional properties for compatibility
  [key: string]: unknown
}

/**
 * Typed React Flow node for Typograph
 */
export type AppNode = Node<BoxNodeData, 'box' | 'group'>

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
