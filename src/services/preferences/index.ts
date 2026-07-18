// Re-export all preferences types and the singleton service
export type { ColorVisionMode, IPreferencesStorage, UserPreferences } from './IPreferencesStorage'
export { DEFAULT_PREFERENCES } from './defaults'
export { LocalStorageAdapter } from './LocalStorageAdapter'
export { UserPreferencesService, preferencesService } from './UserPreferencesService'
