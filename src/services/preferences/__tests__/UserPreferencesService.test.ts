import { describe, it, expect, beforeEach, vi } from 'vitest'

import { DEFAULT_PREFERENCES } from '../defaults'
import { UserPreferencesService } from '../UserPreferencesService'

import type { IPreferencesStorage, UserPreferences } from '../IPreferencesStorage'

// Mock storage adapter
function createMockStorage(
  initialData: UserPreferences | null = null
): IPreferencesStorage & { data: UserPreferences | null } {
  return {
    data: initialData,
    load: vi.fn(function (this: { data: UserPreferences | null }) {
      return Promise.resolve(this.data)
    }),
    save: vi.fn(function (this: { data: UserPreferences | null }, prefs: UserPreferences) {
      this.data = prefs
      return Promise.resolve()
    }),
    clear: vi.fn(function (this: { data: UserPreferences | null }) {
      this.data = null
      return Promise.resolve()
    }),
  }
}

describe('UserPreferencesService', () => {
  let mockStorage: ReturnType<typeof createMockStorage>
  let service: UserPreferencesService

  beforeEach(() => {
    mockStorage = createMockStorage()
    service = new UserPreferencesService(mockStorage)
  })

  describe('load', () => {
    it('returns defaults when storage is empty', async () => {
      const result = await service.load()
      expect(result).toEqual(DEFAULT_PREFERENCES)
    })

    it('returns stored preferences merged with defaults', async () => {
      mockStorage.data = {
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
        layoutDefaults: {},
      }
      service = new UserPreferencesService(mockStorage)

      const result = await service.load()
      expect(result.showMinimap).toBe(false)
      expect(result.theme).toBe('dark')
    })

    it('fills in missing fields with defaults', async () => {
      mockStorage.data = { showMinimap: false } as UserPreferences
      service = new UserPreferencesService(mockStorage)

      const result = await service.load()
      expect(result.showMinimap).toBe(false)
      expect(result.theme).toBe('system') // default
    })

    it('deep merges layoutDefaults from storage with defaults', async () => {
      mockStorage.data = {
        showMinimap: true,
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
        layoutDefaults: { layered: { direction: 'DOWN', nodeSpacing: 120 } },
      }
      service = new UserPreferencesService(mockStorage)

      const result = await service.load()
      expect(result.layoutDefaults.layered?.direction).toBe('DOWN')
      expect(result.layoutDefaults.layered?.nodeSpacing).toBe(120)
    })
  })

  describe('save', () => {
    it('persists partial updates', async () => {
      await service.save({ showMinimap: false })

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(mockStorage.save).toHaveBeenCalled()
      const savedPrefs = mockStorage.data
      expect(savedPrefs?.showMinimap).toBe(false)
      expect(savedPrefs?.theme).toBe('system') // default preserved
    })

    it('deep merges layoutDefaults', async () => {
      await service.save({ layoutDefaults: { layered: { direction: 'DOWN' } } })
      await service.save({ layoutDefaults: { tree: { nodeSpacing: 100 } } })

      const result = await service.load()
      expect(result.layoutDefaults.layered?.direction).toBe('DOWN')
      expect(result.layoutDefaults.tree?.nodeSpacing).toBe(100)
    })

    it('preserves existing properties when updating layoutDefaults for same algorithm', async () => {
      // Set multiple properties for layered algorithm
      await service.save({
        layoutDefaults: {
          layered: { direction: 'DOWN', nodeSpacing: 80, edgeRouting: 'ORTHOGONAL' },
        },
      })

      // Update only one property - should preserve the others
      await service.save({ layoutDefaults: { layered: { direction: 'RIGHT' } } })

      const result = await service.load()
      expect(result.layoutDefaults.layered?.direction).toBe('RIGHT')
      expect(result.layoutDefaults.layered?.nodeSpacing).toBe(80)
      expect(result.layoutDefaults.layered?.edgeRouting).toBe('ORTHOGONAL')
    })
  })

  describe('reset', () => {
    it('restores all defaults', async () => {
      await service.save({ showMinimap: false, theme: 'dark' })
      await service.reset()

      const result = await service.load()
      expect(result).toEqual(DEFAULT_PREFERENCES)
    })

    it('clears storage', async () => {
      await service.reset()
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(mockStorage.clear).toHaveBeenCalled()
    })
  })

  describe('getDefaults', () => {
    it('returns a copy of default preferences', () => {
      const defaults = service.getDefaults()
      expect(defaults).toEqual(DEFAULT_PREFERENCES)
      expect(defaults).not.toBe(DEFAULT_PREFERENCES) // Should be a copy
    })
  })

  describe('import/export', () => {
    it('exports current preferences as json', async () => {
      await service.save({ theme: 'dark', documentPreviewEditorSide: 'right' })

      const exported = service.exportToJson()
      const parsed = JSON.parse(exported) as UserPreferences

      expect(parsed.theme).toBe('dark')
      expect(parsed.documentPreviewEditorSide).toBe('right')
    })

    it('imports preferences from json and merges with existing values', async () => {
      await service.save({ showMinimap: false, documentPreviewEditorSide: 'left' })

      await service.importFromJson(
        JSON.stringify({ theme: 'dark', documentPreviewEditorSide: 'right' })
      )
      const snapshot = service.getSnapshot()

      expect(snapshot.showMinimap).toBe(false)
      expect(snapshot.theme).toBe('dark')
      expect(snapshot.documentPreviewEditorSide).toBe('right')
    })

    it('throws on invalid import json', async () => {
      await expect(service.importFromJson('{not json')).rejects.toThrow(
        'Invalid JSON in preferences file.'
      )
    })
  })

  describe('subscribe', () => {
    it('notifies subscribers on save', async () => {
      const callback = vi.fn()
      service.subscribe(callback)

      await service.save({ showMinimap: false })

      expect(callback).toHaveBeenCalledWith(expect.objectContaining({ showMinimap: false }))
    })

    it('notifies subscribers on reset', async () => {
      const callback = vi.fn()
      service.subscribe(callback)

      await service.reset()

      expect(callback).toHaveBeenCalledWith(DEFAULT_PREFERENCES)
    })

    it('returns unsubscribe function', async () => {
      const callback = vi.fn()
      const unsubscribe = service.subscribe(callback)

      unsubscribe()
      await service.save({ showMinimap: false })

      expect(callback).not.toHaveBeenCalled()
    })

    it('supports multiple subscribers', async () => {
      const callback1 = vi.fn()
      const callback2 = vi.fn()

      service.subscribe(callback1)
      service.subscribe(callback2)

      await service.save({ theme: 'light' })

      expect(callback1).toHaveBeenCalled()
      expect(callback2).toHaveBeenCalled()
    })
  })

  describe('getSnapshot', () => {
    it('returns current preferences', async () => {
      await service.save({ showMinimap: false })

      const snapshot = service.getSnapshot()
      expect(snapshot.showMinimap).toBe(false)
    })
  })

  describe('getServerSnapshot', () => {
    it('returns defaults for SSR', () => {
      const snapshot = service.getServerSnapshot()
      expect(snapshot).toBe(DEFAULT_PREFERENCES)
    })
  })
})
