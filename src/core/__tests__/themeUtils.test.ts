import { describe, it, expect, beforeEach } from 'vitest'

import { applyThemeToDOM, THEME_COLORS, getEffectiveTheme, resolveNodeStyle } from '../themeUtils'

import type { TTheme } from '../graphSchema'

describe('themeUtils', () => {
  beforeEach(() => {
    // Reset document styles
    document.documentElement.style.cssText = ''
    // Clear localStorage
    localStorage.clear()
  })

  describe('getEffectiveTheme', () => {
    beforeEach(() => {
      vi.clearAllMocks()
      localStorage.clear()
    })

    it('returns document theme if provided', () => {
      const result = getEffectiveTheme('blueprint', 'dark')
      expect(result).toBe('blueprint')
    })

    it('returns userThemeOverride when specified and not "system"', () => {
      const result = getEffectiveTheme(undefined, 'dark')
      expect(result).toBe('dark')
    })

    it('falls back to localStorage value when userThemeOverride is not specified', () => {
      localStorage.setItem('diagram-manager.theme', 'pastel')
      const result = getEffectiveTheme(undefined, undefined)
      expect(result).toBe('pastel')
    })

    it('falls back to device preference when no theme info is available', () => {
      // Default mock for matchMedia is likely light or dark depending on setup, usually light in jsdom if unmodified
      // We can rely on default behavior or mock it explicitly if needed.
      // Assuming default is 'light'
      const result = getEffectiveTheme(undefined, undefined)
      expect(result).toBe('light')
    })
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

      // Blueprint now uses light node colors for readability on dark canvas
      expect(root.style.getPropertyValue('--agent')).toBe(colors.agent)
      // Check that node colors are light (for contrast on dark blueprint canvas)
      expect(colors.agent).toBe('#e0f2fe') // Light sky color

      expect(root.style.getPropertyValue('--service')).toBe(colors.service)
      expect(root.style.getPropertyValue('--tool')).toBe(colors.tool)

      // Verify blueprint has dark canvas
      expect(colors.bg).toBe('#0f172a') // Dark slate canvas
      // Blueprint uses light text for contrast on dark background
      expect(colors.nodeInk).toBe('#f8fafc') // Light text on dark blueprint canvas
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

      // Check node-specific text colors (always dark for readability)
      expect(root.style.getPropertyValue('--node-ink')).toBe(colors.nodeInk)
      expect(root.style.getPropertyValue('--node-muted')).toBe(colors.nodeMuted)
    })

    it('should ensure node text colors are appropriate for each theme', () => {
      // Light-background themes use dark text
      const lightThemes: TTheme[] = ['light', 'neutral', 'pastel']
      for (const theme of lightThemes) {
        const colors = THEME_COLORS[theme]
        expect(colors.nodeInk).toBe('#202124')
        expect(colors.nodeMuted).toBe('#5f6368')
      }

      // Dark-background themes use light text for contrast
      const darkThemes: TTheme[] = ['dark', 'blueprint', 'tron', 'tron-music']
      for (const theme of darkThemes) {
        const colors = THEME_COLORS[theme]
        // Dark themes should have light text (not dark)
        expect(colors.nodeInk).not.toBe('#202124')
      }
    })
  })

  describe('resolveNodeStyle', () => {
    it('returns legacy node type colors for known types', () => {
      const style = resolveNodeStyle('light', 'agent')
      expect(style.bgColor).toBe(THEME_COLORS.light.agent)
    })

    it('returns theme default style for undefined node types', () => {
      const style = resolveNodeStyle('light', 'custom-undefined-type')
      expect(style.bgColor).toBe(THEME_COLORS.light.defaultNodeStyle.bgColor)
      expect(style.textColor).toBe(THEME_COLORS.light.defaultNodeStyle.textColor)
    })

    it('respects document-level node type config', () => {
      const docNodeTypes = [
        { type: 'custom-type', style: { bgColor: '#ff0000', textColor: '#ffffff' } },
      ]
      const style = resolveNodeStyle('light', 'custom-type', docNodeTypes)
      expect(style.bgColor).toBe('#ff0000')
      expect(style.textColor).toBe('#ffffff')
    })

    it('returns different defaults for different themes', () => {
      const lightStyle = resolveNodeStyle('light', 'unknown')
      const darkStyle = resolveNodeStyle('dark', 'unknown')

      // Light and dark themes have different default styles
      expect(lightStyle.bgColor).not.toBe(darkStyle.bgColor)
    })

    it('prioritizes theme-scoped document styles over global', () => {
      const docNodeTypes = [
        { type: 'scoped-type', style: { bgColor: '#aaaaaa' } }, // Global
        { type: 'scoped-type', style: { bgColor: '#bbbbbb', themeScope: 'dark' as const } }, // Dark-specific
      ]
      const lightStyle = resolveNodeStyle('light', 'scoped-type', docNodeTypes)
      const darkStyle = resolveNodeStyle('dark', 'scoped-type', docNodeTypes)

      expect(lightStyle.bgColor).toBe('#aaaaaa') // Uses global
      expect(darkStyle.bgColor).toBe('#bbbbbb') // Uses dark-scoped
    })
  })
})
