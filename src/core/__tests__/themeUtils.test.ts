import { describe, it, expect, beforeEach, vi } from 'vitest'
import { applyThemeToDOM, THEME_COLORS } from '../themeUtils'
import type { TTheme } from '../graphSchema'

describe('themeUtils', () => {
  beforeEach(() => {
    // Reset document styles
    document.documentElement.style.cssText = ''
    // Clear localStorage
    localStorage.clear()
  })

  describe('applyThemeToDOM', () => {
    it('should correctly set CSS variables for new node type colors for light theme', () => {
      applyThemeToDOM('light')
      
      const root = document.documentElement
      const colors = THEME_COLORS.light
      
      // Check node type CSS variables
      expect(root.style.getPropertyValue('--agent')).toBe(colors.agent)
      expect(root.style.getPropertyValue('--service')).toBe(colors.service)
      expect(root.style.getPropertyValue('--tool')).toBe(colors.tool)
      expect(root.style.getPropertyValue('--repo')).toBe(colors.repo)
      expect(root.style.getPropertyValue('--queue')).toBe(colors.queue)
      expect(root.style.getPropertyValue('--storage')).toBe(colors.storage)
      expect(root.style.getPropertyValue('--domain')).toBe(colors.domain)
      expect(root.style.getPropertyValue('--eventbus')).toBe(colors.eventbus)
    })

    it('should correctly set CSS variables for new node type colors for dark theme', () => {
      applyThemeToDOM('dark')
      
      const root = document.documentElement
      const colors = THEME_COLORS.dark
      
      // Check node type CSS variables
      expect(root.style.getPropertyValue('--agent')).toBe(colors.agent)
      expect(root.style.getPropertyValue('--service')).toBe(colors.service)
      expect(root.style.getPropertyValue('--tool')).toBe(colors.tool)
      expect(root.style.getPropertyValue('--repo')).toBe(colors.repo)
      expect(root.style.getPropertyValue('--queue')).toBe(colors.queue)
      expect(root.style.getPropertyValue('--storage')).toBe(colors.storage)
      expect(root.style.getPropertyValue('--domain')).toBe(colors.domain)
      expect(root.style.getPropertyValue('--eventbus')).toBe(colors.eventbus)
    })

    it('should correctly set CSS variables for new node type colors for neutral theme', () => {
      applyThemeToDOM('neutral')
      
      const root = document.documentElement
      const colors = THEME_COLORS.neutral
      
      // Check node type CSS variables
      expect(root.style.getPropertyValue('--agent')).toBe(colors.agent)
      expect(root.style.getPropertyValue('--service')).toBe(colors.service)
      expect(root.style.getPropertyValue('--tool')).toBe(colors.tool)
      expect(root.style.getPropertyValue('--repo')).toBe(colors.repo)
      expect(root.style.getPropertyValue('--queue')).toBe(colors.queue)
      expect(root.style.getPropertyValue('--storage')).toBe(colors.storage)
      expect(root.style.getPropertyValue('--domain')).toBe(colors.domain)
      expect(root.style.getPropertyValue('--eventbus')).toBe(colors.eventbus)
    })

    it('should correctly set CSS variables for new node type colors for blueprint theme', () => {
      applyThemeToDOM('blueprint')
      
      const root = document.documentElement
      const colors = THEME_COLORS.blueprint
      
      // Check node type CSS variables
      expect(root.style.getPropertyValue('--agent')).toBe(colors.agent)
      expect(root.style.getPropertyValue('--service')).toBe(colors.service)
      expect(root.style.getPropertyValue('--tool')).toBe(colors.tool)
      expect(root.style.getPropertyValue('--repo')).toBe(colors.repo)
      expect(root.style.getPropertyValue('--queue')).toBe(colors.queue)
      expect(root.style.getPropertyValue('--storage')).toBe(colors.storage)
      expect(root.style.getPropertyValue('--domain')).toBe(colors.domain)
      expect(root.style.getPropertyValue('--eventbus')).toBe(colors.eventbus)
    })

    it('should correctly set CSS variables for new node type colors for pastel theme', () => {
      applyThemeToDOM('pastel')
      
      const root = document.documentElement
      const colors = THEME_COLORS.pastel
      
      // Check node type CSS variables
      expect(root.style.getPropertyValue('--agent')).toBe(colors.agent)
      expect(root.style.getPropertyValue('--service')).toBe(colors.service)
      expect(root.style.getPropertyValue('--tool')).toBe(colors.tool)
      expect(root.style.getPropertyValue('--repo')).toBe(colors.repo)
      expect(root.style.getPropertyValue('--queue')).toBe(colors.queue)
      expect(root.style.getPropertyValue('--storage')).toBe(colors.storage)
      expect(root.style.getPropertyValue('--domain')).toBe(colors.domain)
      expect(root.style.getPropertyValue('--eventbus')).toBe(colors.eventbus)
    })

    it('should also set base CSS variables along with node type colors', () => {
      applyThemeToDOM('light')
      
      const root = document.documentElement
      const colors = THEME_COLORS.light
      
      // Check base theme variables
      expect(root.style.getPropertyValue('--bg')).toBe(colors.bg)
      expect(root.style.getPropertyValue('--panel')).toBe(colors.panel)
      expect(root.style.getPropertyValue('--ink')).toBe(colors.ink)
      expect(root.style.getPropertyValue('--muted')).toBe(colors.muted)
      expect(root.style.getPropertyValue('--accent')).toBe(colors.accent)
      expect(root.style.getPropertyValue('--accent-soft')).toBe(colors.accentSoft)
    })
  })
})
