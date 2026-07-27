/* eslint-disable import-x/order */
import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'

import { DEFAULT_PREFERENCES } from '../../services/preferences'

// We need to mock the service before importing the hooks
vi.mock('../../services/preferences', async () => {
  const actual = await vi.importActual('../../services/preferences')
  let currentPrefs = {
    ...(actual as { DEFAULT_PREFERENCES: typeof DEFAULT_PREFERENCES }).DEFAULT_PREFERENCES,
  }
  const subscribers = new Set<(prefs: typeof currentPrefs) => void>()

  return {
    ...actual,
    preferencesService: {
      getSnapshot: () => currentPrefs,
      getServerSnapshot: () =>
        (actual as { DEFAULT_PREFERENCES: typeof DEFAULT_PREFERENCES }).DEFAULT_PREFERENCES,
      subscribe: (cb: (prefs: typeof currentPrefs) => void) => {
        subscribers.add(cb)
        return () => subscribers.delete(cb)
      },
      save: vi.fn((patch: Partial<typeof currentPrefs>) => {
        currentPrefs = { ...currentPrefs, ...patch }
        for (const sub of subscribers) {
          sub(currentPrefs)
        }
        return Promise.resolve()
      }),
      reset: vi.fn(() => {
        currentPrefs = {
          ...(actual as { DEFAULT_PREFERENCES: typeof DEFAULT_PREFERENCES }).DEFAULT_PREFERENCES,
        }
        for (const sub of subscribers) {
          sub(currentPrefs)
        }
        return Promise.resolve()
      }),
      // Helper for tests to reset state
      __resetForTest: () => {
        currentPrefs = {
          ...(actual as { DEFAULT_PREFERENCES: typeof DEFAULT_PREFERENCES }).DEFAULT_PREFERENCES,
        }
      },
    },
  }
})

// Import after mocking
import { preferencesService } from '../../services/preferences'
import {
  useUserPreferences,
  useUpdatePreferences,
  useResetPreferences,
} from '../useUserPreferences'

describe('useUserPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset the mock service state
    ;(preferencesService as unknown as { __resetForTest: () => void }).__resetForTest()
  })

  describe('useUserPreferences', () => {
    it('returns current preferences', () => {
      const { result } = renderHook(() => useUserPreferences())

      expect(result.current.showMinimap).toBe(true)
      expect(result.current.theme).toBe('system')
    })

    it('updates when preferences change', async () => {
      const { result } = renderHook(() => useUserPreferences())

      expect(result.current.showMinimap).toBe(true)

      await act(async () => {
        await preferencesService.save({ showMinimap: false })
      })

      expect(result.current.showMinimap).toBe(false)
    })
  })

  describe('useUpdatePreferences', () => {
    it('returns a stable callback', () => {
      const { result, rerender } = renderHook(() => useUpdatePreferences())

      const firstCallback = result.current
      rerender()
      const secondCallback = result.current

      expect(firstCallback).toBe(secondCallback)
    })

    it('persists changes', async () => {
      const { result: updateResult } = renderHook(() => useUpdatePreferences())
      const { result: prefsResult } = renderHook(() => useUserPreferences())

      await act(async () => {
        updateResult.current({ theme: 'dark' })
        // Wait for async save
        await new Promise((r) => setTimeout(r, 0))
      })

      expect(prefsResult.current.theme).toBe('dark')
    })
  })

  describe('useResetPreferences', () => {
    it('returns a stable callback', () => {
      const { result, rerender } = renderHook(() => useResetPreferences())

      const firstCallback = result.current
      rerender()
      const secondCallback = result.current

      expect(firstCallback).toBe(secondCallback)
    })

    it('restores defaults', async () => {
      const { result: resetResult } = renderHook(() => useResetPreferences())
      const { result: prefsResult } = renderHook(() => useUserPreferences())

      // First change something
      await act(async () => {
        await preferencesService.save({ showMinimap: false, theme: 'dark' })
      })

      expect(prefsResult.current.showMinimap).toBe(false)

      // Then reset
      await act(async () => {
        resetResult.current()
        await new Promise((r) => setTimeout(r, 0))
      })

      expect(prefsResult.current.showMinimap).toBe(true)
      expect(prefsResult.current.theme).toBe('system')
    })
  })
})
