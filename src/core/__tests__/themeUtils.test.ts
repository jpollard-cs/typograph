import { describe, it, expect, beforeEach } from 'vitest'

import {
  applyThemeToDOM,
  THEME_COLORS,
  getEffectiveTheme,
  resolveMermaidAppearanceConfig,
} from '../themeUtils'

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
      // Blueprint uses light text on dark nodes (nodeBg is #334155)
      expect(colors.nodeInk).toBe('#f8fafc') // Light text for dark node backgrounds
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
      expect(root.style.getPropertyValue('--icon-button-active-bg')).toBe(colors.accentSoft)
      expect(root.style.getPropertyValue('--icon-button-active-ink')).toBe(colors.accent)
      expect(root.style.getPropertyValue('--icon-button-active-border')).toBe(colors.accent)

      // Check node-specific text colors (always dark for readability)
      expect(root.style.getPropertyValue('--node-ink')).toBe(colors.nodeInk)
      expect(root.style.getPropertyValue('--node-muted')).toBe(colors.nodeMuted)
      expect(root.style.getPropertyValue('--default-node-bg')).toBe(colors.defaultNodeStyle.bgColor)
      expect(root.style.getPropertyValue('--default-node-text')).toBe(
        colors.defaultNodeStyle.textColor
      )
      expect(root.style.getPropertyValue('--default-node-border')).toBe(
        colors.defaultNodeStyle.borderColor
      )
      expect(root.style.getPropertyValue('--remote-node-bg')).toBe(colors.remoteNodeStyle.bgColor)
      expect(root.style.getPropertyValue('--remote-node-text')).toBe(
        colors.remoteNodeStyle.textColor
      )
      expect(root.style.getPropertyValue('--remote-node-border')).toBe(
        colors.remoteNodeStyle.borderColor
      )
    })

    it('should set admonition CSS variables for each built-in theme', () => {
      const kinds = ['note', 'tip', 'info', 'warning', 'danger', 'caution'] as const

      for (const theme of Object.keys(THEME_COLORS) as TTheme[]) {
        applyThemeToDOM(theme)
        const root = document.documentElement
        const colors = THEME_COLORS[theme]

        for (const kind of kinds) {
          expect(root.style.getPropertyValue(`--admonition-${kind}-bg`)).toBe(
            colors.admonitions[kind].bg
          )
          expect(root.style.getPropertyValue(`--admonition-${kind}-border`)).toBe(
            colors.admonitions[kind].border
          )
          expect(root.style.getPropertyValue(`--admonition-${kind}-text`)).toBe(
            colors.admonitions[kind].text
          )
          expect(root.style.getPropertyValue(`--admonition-${kind}-title`)).toBe(
            colors.admonitions[kind].title
          )
        }
      }
    })

    it('should expose every strongly typed chart-series color as a CSS variable', () => {
      for (const theme of Object.keys(THEME_COLORS) as TTheme[]) {
        applyThemeToDOM(theme)
        const root = document.documentElement

        THEME_COLORS[theme].chartSeries.forEach((color, index) => {
          expect(root.style.getPropertyValue(`--chart-series-${index + 1}`)).toBe(color)
        })
      }
    })

    it('should ensure node text colors match node background for readability', () => {
      // Light-ish node themes use dark text.
      const lightNodeThemes: TTheme[] = ['light', 'neutral', 'pastel']
      for (const theme of lightNodeThemes) {
        const colors = THEME_COLORS[theme]
        expect(colors.nodeInk).toBe('#202124') // Dark text on light nodes
        expect(colors.nodeMuted).toBe('#5f6368')
      }

      // Dark and blueprint themes use light text on dark node backgrounds.
      const darkColors = THEME_COLORS.dark
      expect(darkColors.nodeInk).toBe('#e4e4e7')
      expect(darkColors.nodeMuted).toBe('#a1a1aa')

      const blueprintColors = THEME_COLORS.blueprint
      expect(blueprintColors.nodeInk).toBe('#f8fafc') // Light text on dark nodes
      expect(blueprintColors.nodeMuted).toBe('#94a3b8')
    })
  })

  describe('resolveMermaidAppearanceConfig', () => {
    it('merges appearance overrides onto theme defaults', () => {
      const config = resolveMermaidAppearanceConfig('blueprint', {
        mermaidTheme: 'neutral',
        mermaidThemeVariables: { actorBkg: '#123456' },
      })

      expect(config.theme).toBe('neutral')
      expect(config.darkMode).toBe(true)
      expect(config.themeVariables).toEqual({ actorBkg: '#123456' })
    })

    it('keeps flowchart and sequence card fills aligned across base themes', () => {
      const baseThemes: TTheme[] = ['dark', 'neutral', 'blueprint', 'pastel', 'tron', 'tron-music']
      for (const theme of baseThemes) {
        const config = resolveMermaidAppearanceConfig(theme)
        const vars = config.themeVariables || {}
        expect(vars.mainBkg).toBe(vars.actorBkg)
        expect(vars.mainBkg).toBe(vars.labelBoxBkgColor)
      }
    })
  })
})
