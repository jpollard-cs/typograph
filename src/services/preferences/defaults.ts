import type { UserPreferences } from './IPreferencesStorage'

/**
 * Default user preferences.
 * Used when no preferences are stored or on reset.
 */
export const DEFAULT_PREFERENCES: UserPreferences = {
  showMinimap: true,
  hideUnlinked: false,
  preventBrowserZoom: true,
  reduceMotion: false,
  highContrast: false,
  colorVisionMode: 'default',
  theme: 'system',
  documentPreviewEditorSide: 'left',
  documentPanelDesktopMode: 'quarter',
  documentPanelMobileMode: 'hidden',
  documentPreviewFocusMode: false,
  documentPanelSelectionDocId: null,
  documentPanelSelectedNodeId: null,
  documentPanelSelectedEdgeId: null,
  layoutDefaults: {},
}
