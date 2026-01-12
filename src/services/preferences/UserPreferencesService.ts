import { DEFAULT_PREFERENCES } from './defaults'
import { LocalStorageAdapter } from './LocalStorageAdapter'

import type { IPreferencesStorage, UserPreferences } from './IPreferencesStorage'

type Subscriber = (prefs: UserPreferences) => void

/**
 * Main user preferences service.
 * Provides reactive subscription model compatible with React's useSyncExternalStore.
 */
export class UserPreferencesService {
  private storage: IPreferencesStorage
  private currentPrefs: UserPreferences = { ...DEFAULT_PREFERENCES }
  private subscribers = new Set<Subscriber>()
  private initialized = false
  private initPromise: Promise<void> | null = null

  constructor(storage: IPreferencesStorage) {
    this.storage = storage
  }

  /**
   * Initialize the service by loading from storage.
   * Safe to call multiple times - only runs once.
   */
  async init(): Promise<void> {
    if (this.initialized) return
    if (this.initPromise) return this.initPromise

    this.initPromise = (async () => {
      try {
        const stored = await this.storage.load()
        if (stored) {
          const merged: UserPreferences = {
            ...DEFAULT_PREFERENCES,
            ...stored,
          }

          if (stored.layoutDefaults) {
            merged.layoutDefaults = {
              ...DEFAULT_PREFERENCES.layoutDefaults,
              ...stored.layoutDefaults,
            }
          }

          this.currentPrefs = merged
        }
      } catch {
        // Use defaults on error
      }
      this.initialized = true
    })()

    return this.initPromise
  }

  /**
   * Load and return current preferences.
   * Waits for initialization if needed.
   */
  async load(): Promise<UserPreferences> {
    await this.init()
    return { ...this.currentPrefs }
  }

  /**
   * Save partial preferences update.
   * Merges with current preferences and notifies subscribers.
   */
  async save(patch: Partial<UserPreferences>): Promise<void> {
    await this.init()

    // Deep merge for layoutDefaults
    const newPrefs: UserPreferences = {
      ...this.currentPrefs,
      ...patch,
    }

    if (patch.layoutDefaults) {
      const currentLayoutDefaults = (this.currentPrefs.layoutDefaults ?? {}) as any
      const patchLayoutDefaults = patch.layoutDefaults as any

      newPrefs.layoutDefaults = { ...currentLayoutDefaults }

      for (const [algo, settings] of Object.entries(patchLayoutDefaults)) {
        if (settings && typeof settings === 'object') {
          ;(newPrefs.layoutDefaults as any)[algo] = {
            ...(currentLayoutDefaults[algo] ?? {}),
            ...settings,
          }
        }
      }
    }

    this.currentPrefs = newPrefs

    // Persist to storage (fire-and-forget)
    void this.storage.save(newPrefs)

    // Notify subscribers
    this.notifySubscribers()
  }

  /**
   * Reset all preferences to defaults.
   */
  async reset(): Promise<void> {
    this.currentPrefs = { ...DEFAULT_PREFERENCES }
    await this.storage.clear()
    this.notifySubscribers()
  }

  /**
   * Get default preferences.
   */
  getDefaults(): UserPreferences {
    return { ...DEFAULT_PREFERENCES }
  }

  /**
   * Get current preferences snapshot (for useSyncExternalStore).
   * Returns a stable reference if preferences haven't changed.
   */
  getSnapshot = (): UserPreferences => {
    return this.currentPrefs
  }

  /**
   * Get server snapshot (for SSR).
   * Returns defaults since we can't access localStorage on server.
   */
  getServerSnapshot = (): UserPreferences => {
    return DEFAULT_PREFERENCES
  }

  /**
   * Subscribe to preference changes (for useSyncExternalStore).
   * Returns unsubscribe function.
   */
  subscribe = (callback: Subscriber): (() => void) => {
    this.subscribers.add(callback)

    // Ensure initialized - start loading in background
    if (!this.initialized && !this.initPromise) {
      void this.init()
    }

    return () => {
      this.subscribers.delete(callback)
    }
  }

  private notifySubscribers(): void {
    for (const subscriber of this.subscribers) {
      try {
        subscriber(this.currentPrefs)
      } catch {
        // Ignore subscriber errors
      }
    }
  }
}

// Singleton instance with localStorage adapter
export const preferencesService = new UserPreferencesService(new LocalStorageAdapter())

// Auto-initialize on import (non-blocking)
if (typeof window !== 'undefined') {
  void preferencesService.init()
}
