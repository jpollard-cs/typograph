import type { TLayoutAlgorithm, TLayoutDirection, TEdgeRouting } from '../../core/graphSchema'

export type ColorVisionMode = 'default' | 'red-green' | 'blue-yellow'

/**
 * User preferences that persist across sessions.
 * These are app-level settings that stay local, NOT document-level settings.
 */
export interface UserPreferences {
  /** Whether the minimap is visible */
  showMinimap: boolean
  /** Whether to hide nodes without any edges */
  hideUnlinked: boolean
  /** Whether to block browser-level zoom shortcuts/gestures and keep zoom in-app */
  preventBrowserZoom: boolean
  /** Whether to reduce non-essential animation and transition effects */
  reduceMotion: boolean
  /** Whether to strengthen UI borders, text contrast, and focus indicators */
  highContrast: boolean
  /** Alternate node palette for common color-vision differences */
  colorVisionMode: ColorVisionMode
  /** App-level theme preference: explicit choice or follow system */
  theme: 'light' | 'dark' | 'system'
  /** Description editor side in desktop document preview mode */
  documentPreviewEditorSide: 'left' | 'right'
  /** Persisted desktop document panel mode */
  documentPanelDesktopMode: 'hidden' | 'quarter' | 'half' | 'full' | 'preview'
  /** Persisted mobile document panel mode */
  documentPanelMobileMode: 'hidden' | 'half' | 'full'
  /** Whether preview mode focus-lock is enabled */
  documentPreviewFocusMode: boolean
  /** Document id associated with the last selected panel entity */
  documentPanelSelectionDocId: string | null
  /** Last selected node id in the document panel (if any) */
  documentPanelSelectedNodeId: string | null
  /** Last selected edge id in the document panel (if any) */
  documentPanelSelectedEdgeId: string | null
  /** Per-algorithm layout defaults (remembered across sessions) */
  layoutDefaults: Partial<
    Record<
      TLayoutAlgorithm,
      {
        direction?: TLayoutDirection
        edgeRouting?: TEdgeRouting
        nodeSpacing?: number
        layerSpacing?: number
      }
    >
  >
}

/**
 * Abstract storage backend for user preferences.
 * Allows swapping localStorage for cloud storage in the future.
 */
export interface IPreferencesStorage {
  /** Load preferences from storage, returns null if not found */
  load(): Promise<UserPreferences | null>
  /** Save preferences to storage */
  save(prefs: UserPreferences): Promise<void>
  /** Clear all preferences from storage */
  clear(): Promise<void>
}
