import { DEFAULT_PREFERENCES } from './defaults'

import type { IPreferencesStorage, UserPreferences } from './IPreferencesStorage'

const STORAGE_KEY = 'diagram-manager.preferences'

// Legacy keys for backward-compatible migration
const LEGACY_KEYS = {
  layoutSettings: 'diagram-manager.layoutSettings',
  showMinimap: 'diagram-manager.showMinimap',
  theme: 'diagram-manager.theme',
} as const

/**
 * localStorage implementation of IPreferencesStorage.
 * Includes backward-compatible migration from legacy keys.
 */
export class LocalStorageAdapter implements IPreferencesStorage {
  private migrated = false

  async load(): Promise<UserPreferences | null> {
    if (typeof localStorage === 'undefined') {
      return null
    }

    try {
      // Try new consolidated key first
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        return JSON.parse(stored) as UserPreferences
      }

      // No new key found - try migration from legacy keys
      if (!this.migrated) {
        const migrated = this.migrateFromLegacyKeys()
        if (migrated) {
          // Save migrated data and clean up legacy keys
          await this.save(migrated)
          this.cleanupLegacyKeys()
          return migrated
        }
        this.migrated = true
      }

      return null
    } catch {
      return null
    }
  }

  save(prefs: UserPreferences): Promise<void> {
    if (typeof localStorage === 'undefined') {
      return Promise.resolve()
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      // Ignore storage errors (quota exceeded, etc.)
    }
    return Promise.resolve()
  }

  clear(): Promise<void> {
    if (typeof localStorage === 'undefined') {
      return Promise.resolve()
    }

    try {
      localStorage.removeItem(STORAGE_KEY)
      this.cleanupLegacyKeys()
    } catch {
      // Ignore storage errors
    }
    return Promise.resolve()
  }

  /**
   * Migrate from old fragmented localStorage keys to unified preferences.
   */
  private migrateFromLegacyKeys(): UserPreferences | null {
    try {
      const hasAnyLegacy =
        localStorage.getItem(LEGACY_KEYS.layoutSettings) !== null ||
        localStorage.getItem(LEGACY_KEYS.showMinimap) !== null ||
        localStorage.getItem(LEGACY_KEYS.theme) !== null

      if (!hasAnyLegacy) {
        return null
      }

      const prefs: UserPreferences = { ...DEFAULT_PREFERENCES }

      // Migrate layout settings
      const layoutSettingsRaw = localStorage.getItem(LEGACY_KEYS.layoutSettings)
      if (layoutSettingsRaw) {
        try {
          prefs.layoutDefaults = JSON.parse(layoutSettingsRaw) as UserPreferences['layoutDefaults']
        } catch {
          // Ignore parse errors
        }
      }

      // Migrate minimap setting
      const minimapRaw = localStorage.getItem(LEGACY_KEYS.showMinimap)
      if (minimapRaw !== null) {
        prefs.showMinimap = minimapRaw !== 'false'
      }

      // Migrate theme setting
      // Old format stored document themes ('light', 'dark', 'neutral', etc.)
      // New format only stores app theme ('light', 'dark', 'system')
      const themeRaw = localStorage.getItem(LEGACY_KEYS.theme)
      if (themeRaw === 'light' || themeRaw === 'dark') {
        prefs.theme = themeRaw
      }
      // Other themes (neutral, blueprint, pastel) are document-level, don't migrate

      return prefs
    } catch {
      return null
    }
  }

  /**
   * Remove legacy keys after migration.
   */
  private cleanupLegacyKeys(): void {
    try {
      localStorage.removeItem(LEGACY_KEYS.layoutSettings)
      localStorage.removeItem(LEGACY_KEYS.showMinimap)
      localStorage.removeItem(LEGACY_KEYS.theme)
    } catch {
      // Ignore errors
    }
  }
}
