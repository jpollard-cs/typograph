import { useCallback, useSyncExternalStore } from 'react'

import { preferencesService, type UserPreferences } from '../services/preferences'

/**
 * React hook for reading user preferences.
 * Uses useSyncExternalStore for proper React 18 concurrent rendering support.
 *
 * @example
 * const prefs = useUserPreferences()
 * console.log(prefs.showMinimap) // true
 */
export function useUserPreferences(): UserPreferences {
  return useSyncExternalStore(
    preferencesService.subscribe,
    preferencesService.getSnapshot,
    preferencesService.getServerSnapshot
  )
}

/**
 * React hook for updating user preferences.
 * Returns a stable callback that merges partial updates.
 *
 * @example
 * const updatePrefs = useUpdatePreferences()
 * updatePrefs({ showMinimap: false })
 */
export function useUpdatePreferences(): (patch: Partial<UserPreferences>) => void {
  return useCallback((patch: Partial<UserPreferences>) => {
    void preferencesService.save(patch)
  }, [])
}

/**
 * React hook for resetting preferences to defaults.
 *
 * @example
 * const resetPrefs = useResetPreferences()
 * resetPrefs() // Restores all defaults
 */
export function useResetPreferences(): () => void {
  return useCallback(() => {
    void preferencesService.reset()
  }, [])
}
