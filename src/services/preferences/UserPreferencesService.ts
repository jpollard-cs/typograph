import { DEFAULT_PREFERENCES } from './defaults'
import { LocalStorageAdapter } from './LocalStorageAdapter'

import type { ColorVisionMode, IPreferencesStorage, UserPreferences } from './IPreferencesStorage'

type Subscriber = (prefs: UserPreferences) => void
type LayoutDefaults = NonNullable<UserPreferences['layoutDefaults']>
type LayoutDefaultsEntry = Exclude<LayoutDefaults[keyof LayoutDefaults], undefined>

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object')
}

function isLayoutDefaultsEntry(value: unknown): value is LayoutDefaultsEntry {
  return isRecord(value)
}

function isColorVisionMode(value: unknown): value is ColorVisionMode {
  return value === 'default' || value === 'red-green' || value === 'blue-yellow'
}

function normalizePreferences(current: UserPreferences, imported: unknown): UserPreferences {
  if (!isRecord(imported)) {
    throw new Error('Preferences import must be a JSON object.')
  }

  const next: UserPreferences = {
    ...current,
    showMinimap:
      typeof imported.showMinimap === 'boolean' ? imported.showMinimap : current.showMinimap,
    hideUnlinked:
      typeof imported.hideUnlinked === 'boolean' ? imported.hideUnlinked : current.hideUnlinked,
    preventBrowserZoom:
      typeof imported.preventBrowserZoom === 'boolean'
        ? imported.preventBrowserZoom
        : current.preventBrowserZoom,
    reduceMotion:
      typeof imported.reduceMotion === 'boolean' ? imported.reduceMotion : current.reduceMotion,
    highContrast:
      typeof imported.highContrast === 'boolean' ? imported.highContrast : current.highContrast,
    colorVisionMode: isColorVisionMode(imported.colorVisionMode)
      ? imported.colorVisionMode
      : current.colorVisionMode,
    theme:
      imported.theme === 'light' || imported.theme === 'dark' || imported.theme === 'system'
        ? imported.theme
        : current.theme,
    documentPreviewEditorSide:
      imported.documentPreviewEditorSide === 'left' ||
      imported.documentPreviewEditorSide === 'right'
        ? imported.documentPreviewEditorSide
        : current.documentPreviewEditorSide,
    documentPanelDesktopMode:
      imported.documentPanelDesktopMode === 'hidden' ||
      imported.documentPanelDesktopMode === 'quarter' ||
      imported.documentPanelDesktopMode === 'half' ||
      imported.documentPanelDesktopMode === 'full' ||
      imported.documentPanelDesktopMode === 'preview'
        ? imported.documentPanelDesktopMode
        : current.documentPanelDesktopMode,
    documentPanelMobileMode:
      imported.documentPanelMobileMode === 'hidden' ||
      imported.documentPanelMobileMode === 'half' ||
      imported.documentPanelMobileMode === 'full'
        ? imported.documentPanelMobileMode
        : current.documentPanelMobileMode,
    documentPreviewFocusMode:
      typeof imported.documentPreviewFocusMode === 'boolean'
        ? imported.documentPreviewFocusMode
        : current.documentPreviewFocusMode,
    documentPanelSelectionDocId:
      typeof imported.documentPanelSelectionDocId === 'string' ||
      imported.documentPanelSelectionDocId === null
        ? imported.documentPanelSelectionDocId
        : current.documentPanelSelectionDocId,
    documentPanelSelectedNodeId:
      typeof imported.documentPanelSelectedNodeId === 'string' ||
      imported.documentPanelSelectedNodeId === null
        ? imported.documentPanelSelectedNodeId
        : current.documentPanelSelectedNodeId,
    documentPanelSelectedEdgeId:
      typeof imported.documentPanelSelectedEdgeId === 'string' ||
      imported.documentPanelSelectedEdgeId === null
        ? imported.documentPanelSelectedEdgeId
        : current.documentPanelSelectedEdgeId,
    layoutDefaults: { ...(current.layoutDefaults ?? {}) },
  }

  if (isRecord(imported.layoutDefaults)) {
    next.layoutDefaults = {
      ...(current.layoutDefaults ?? {}),
      ...(imported.layoutDefaults as UserPreferences['layoutDefaults']),
    }
  }

  return next
}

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
          this.currentPrefs = normalizePreferences(DEFAULT_PREFERENCES, stored)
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
      const currentLayoutDefaults: LayoutDefaults = this.currentPrefs.layoutDefaults ?? {}
      const patchLayoutDefaults: LayoutDefaults = patch.layoutDefaults
      const mergedLayoutDefaults: LayoutDefaults = { ...currentLayoutDefaults }

      for (const algo of Object.keys(patchLayoutDefaults) as Array<keyof LayoutDefaults>) {
        const incoming = patchLayoutDefaults[algo]
        if (!isLayoutDefaultsEntry(incoming)) continue

        const existing = currentLayoutDefaults[algo]
        mergedLayoutDefaults[algo] = {
          ...(isLayoutDefaultsEntry(existing) ? existing : {}),
          ...incoming,
        }
      }

      newPrefs.layoutDefaults = mergedLayoutDefaults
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
   * Export the current preferences as JSON text.
   */
  exportToJson(pretty = true): string {
    const spacing = pretty ? 2 : 0
    return JSON.stringify(this.currentPrefs, null, spacing)
  }

  /**
   * Import preferences from JSON text.
   * Merges with the current preferences and persists the result.
   */
  async importFromJson(json: string): Promise<UserPreferences> {
    await this.init()

    let parsed: unknown
    try {
      parsed = JSON.parse(json)
    } catch {
      throw new Error('Invalid JSON in preferences file.')
    }

    const normalized = normalizePreferences(this.currentPrefs, parsed)
    this.currentPrefs = normalized
    await this.storage.save(normalized)
    this.notifySubscribers()
    return { ...normalized }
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
