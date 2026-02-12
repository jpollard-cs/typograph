import { describe, it, expect, beforeEach, vi } from 'vitest'

import { DEFAULT_PREFERENCES } from '../defaults'
import { LocalStorageAdapter } from '../LocalStorageAdapter'

import type { UserPreferences } from '../IPreferencesStorage'

// Mock localStorage
const mockStorage: Record<string, string> = {}
const localStorageMock = {
  getItem: vi.fn((key: string) => mockStorage[key] ?? null),
  setItem: vi.fn((key: string, value: string) => {
    mockStorage[key] = value
  }),
  removeItem: vi.fn((key: string) => {
    delete mockStorage[key]
  }),
  clear: vi.fn(() => {
    for (const key of Object.keys(mockStorage)) {
      delete mockStorage[key]
    }
  }),
}

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
})

describe('LocalStorageAdapter', () => {
  let adapter: LocalStorageAdapter

  beforeEach(() => {
    // Clear mock storage
    for (const key of Object.keys(mockStorage)) {
      delete mockStorage[key]
    }
    vi.clearAllMocks()
    adapter = new LocalStorageAdapter()
  })

  describe('load', () => {
    it('returns null when storage is empty', async () => {
      const result = await adapter.load()
      expect(result).toBeNull()
    })

    it('returns parsed preferences when stored', async () => {
      const prefs: UserPreferences = {
        showMinimap: false,
        hideUnlinked: false,
        preventBrowserZoom: true,
        theme: 'dark',
        documentPreviewEditorSide: 'left',
        documentPanelDesktopMode: 'quarter',
        documentPanelMobileMode: 'hidden',
        documentPreviewFocusMode: false,
        documentPanelSelectionDocId: null,
        documentPanelSelectedNodeId: null,
        documentPanelSelectedEdgeId: null,
        layoutDefaults: { layered: { direction: 'DOWN' } },
      }
      mockStorage['diagram-manager.preferences'] = JSON.stringify(prefs)

      const result = await adapter.load()
      expect(result).toEqual(prefs)
    })

    it('returns null on corrupt JSON', async () => {
      mockStorage['diagram-manager.preferences'] = 'not-json{'

      const result = await adapter.load()
      expect(result).toBeNull()
    })

    it('migrates from legacy showMinimap key', async () => {
      mockStorage['diagram-manager.showMinimap'] = 'false'

      const result = await adapter.load()
      expect(result).not.toBeNull()
      expect(result?.showMinimap).toBe(false)
    })

    it('migrates from legacy theme key (light)', async () => {
      mockStorage['diagram-manager.theme'] = 'light'

      const result = await adapter.load()
      expect(result).not.toBeNull()
      expect(result?.theme).toBe('light')
    })

    it('migrates from legacy theme key (dark)', async () => {
      mockStorage['diagram-manager.theme'] = 'dark'

      const result = await adapter.load()
      expect(result).not.toBeNull()
      expect(result?.theme).toBe('dark')
    })

    it('does not migrate non-app themes (neutral, blueprint, pastel)', async () => {
      mockStorage['diagram-manager.theme'] = 'blueprint'

      const result = await adapter.load()
      expect(result).not.toBeNull()
      // Should use default 'system' since 'blueprint' is a document theme
      expect(result?.theme).toBe('system')
    })

    it('migrates from legacy layoutSettings key', async () => {
      const layoutSettings = { layered: { direction: 'RIGHT', nodeSpacing: 100 } }
      mockStorage['diagram-manager.layoutSettings'] = JSON.stringify(layoutSettings)

      const result = await adapter.load()
      expect(result).not.toBeNull()
      expect(result?.layoutDefaults).toEqual(layoutSettings)
    })

    it('cleans up legacy keys after migration', async () => {
      mockStorage['diagram-manager.showMinimap'] = 'true'
      mockStorage['diagram-manager.theme'] = 'dark'
      mockStorage['diagram-manager.layoutSettings'] = JSON.stringify({})

      await adapter.load()

      // Legacy keys should be removed
      expect(mockStorage['diagram-manager.showMinimap']).toBeUndefined()
      expect(mockStorage['diagram-manager.theme']).toBeUndefined()
      expect(mockStorage['diagram-manager.layoutSettings']).toBeUndefined()
      // New key should exist
      expect(mockStorage['diagram-manager.preferences']).toBeDefined()
    })
  })

  describe('save', () => {
    it('persists preferences to localStorage', async () => {
      const prefs: UserPreferences = {
        showMinimap: false,
        hideUnlinked: false,
        preventBrowserZoom: true,
        theme: 'light',
        documentPreviewEditorSide: 'left',
        documentPanelDesktopMode: 'quarter',
        documentPanelMobileMode: 'hidden',
        documentPreviewFocusMode: false,
        documentPanelSelectionDocId: null,
        documentPanelSelectedNodeId: null,
        documentPanelSelectedEdgeId: null,
        layoutDefaults: {},
      }

      await adapter.save(prefs)

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'diagram-manager.preferences',
        JSON.stringify(prefs)
      )
    })
  })

  describe('clear', () => {
    it('removes preferences from localStorage', async () => {
      mockStorage['diagram-manager.preferences'] = JSON.stringify(DEFAULT_PREFERENCES)

      await adapter.clear()

      expect(localStorageMock.removeItem).toHaveBeenCalledWith('diagram-manager.preferences')
    })

    it('removes legacy keys', async () => {
      mockStorage['diagram-manager.showMinimap'] = 'true'
      mockStorage['diagram-manager.theme'] = 'dark'
      mockStorage['diagram-manager.layoutSettings'] = '{}'

      await adapter.clear()

      expect(localStorageMock.removeItem).toHaveBeenCalledWith('diagram-manager.showMinimap')
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('diagram-manager.theme')
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('diagram-manager.layoutSettings')
    })
  })
})
