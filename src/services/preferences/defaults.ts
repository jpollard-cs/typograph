import type { UserPreferences } from './IPreferencesStorage'

/**
 * Default user preferences.
 * Used when no preferences are stored or on reset.
 */
export const DEFAULT_PREFERENCES: UserPreferences = {
  showMinimap: true,
  hideUnlinked: false,
  theme: 'system',
  documentPreviewEditorSide: 'left',
  layoutDefaults: {},
}
