import type { UserPreferences } from './IPreferencesStorage'

/**
 * Default user preferences.
 * Used when no preferences are stored or on reset.
 */
export const DEFAULT_PREFERENCES: UserPreferences = {
  showMinimap: true,
  theme: 'system',
  layoutDefaults: {},
}
