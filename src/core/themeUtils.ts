import { BackgroundVariant } from '@xyflow/react'

import type { TTheme, TBackgroundPattern } from './graphSchema'

/** Mermaid theme options */
export type TMermaidTheme = 'default' | 'dark' | 'neutral' | 'forest' | 'base'

// Import BackgroundVariant enum from @xyflow/react
// This provides the enum values (Dots, Lines, Cross) for background pattern configuration

/**
 * Theme colors and CSS variables for each theme mode
 */
export interface ThemeColors {
  /** Background color for the canvas */
  bg: string
  /** Subtle background for hover states */
  bgSubtle: string
  /** Panel background color */
  panel: string
  /** Primary text color */
  ink: string
  /** Muted/secondary text color */
  muted: string
  /** Border color */
  border: string
  /** Accent color for interactive elements */
  accent: string
  /** Soft accent for backgrounds */
  accentSoft: string

  // Node-specific colors (always ensure good contrast)
  /** Node text color - always dark for readability on light node backgrounds */
  nodeInk: string
  /** Node muted text color */
  nodeMuted: string
  /** Node background color fallback */
  nodeBg: string

  // Node type colors (always light/pastel for readability)
  agent: string
  service: string
  tool: string
  repo: string
  queue: string
  storage: string
  domain: string
  eventbus: string

  // Button colors
  buttonBg: string
  buttonInk: string
}

/**
 * HINT: Theme definitions with color schemes
 * Each theme provides colors optimized for different use cases and preferences
 */
/**
 * Light pastel colors used for nodes across all themes
 * These ensure good contrast with dark text regardless of canvas theme
 */
const LIGHT_NODE_COLORS = {
  agent: '#e3f2fd', // Light blue
  service: '#ffe9e3', // Light coral
  tool: '#eef7e8', // Light green
  repo: '#e6f5f5', // Light teal
  queue: '#fff0d4', // Light amber
  storage: '#eae8ff', // Light purple
  domain: '#f5e8f7', // Light magenta
  eventbus: '#f0f9ff', // Light sky
}

/**
 * Node text colors - always dark for readability
 * These are used for text inside nodes regardless of theme
 */
const NODE_TEXT_COLORS = {
  ink: '#202124', // Dark text for node labels
  muted: '#5f6368', // Muted dark for secondary text
}

export const THEME_COLORS: Record<TTheme, ThemeColors> = {
  light: {
    bg: '#fcfbfa',
    bgSubtle: '#f4f4f5',
    panel: '#ffffff',
    ink: '#202124',
    muted: '#667085',
    border: '#e4e4e7',
    accent: '#16a34a',
    accentSoft: '#d1fae5',
    // Node text - always dark
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    nodeBg: '#ffffff', // White base
    // Light theme node colors (pastels)
    ...LIGHT_NODE_COLORS,
    buttonBg: '#ffffff',
    buttonInk: '#202124',
  },
  dark: {
    bg: '#1a1a1a',
    bgSubtle: '#3a3a3a',
    panel: '#2a2a2a',
    ink: '#e4e4e7',
    muted: '#a1a1aa',
    border: '#52525b',
    accent: '#22c55e',
    accentSoft: '#14532d',
    // Node text - always dark (nodes stay light even in dark mode)
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    nodeBg: '#1e293b', // Dark slate base
    // Dark theme still uses light node colors for contrast on dark canvas
    ...LIGHT_NODE_COLORS,
    buttonBg: '#e4e4e7',
    buttonInk: '#18181b',
  },
  neutral: {
    bg: '#f5f5f5',
    bgSubtle: '#e5e5e5',
    panel: '#fafafa',
    ink: '#333333',
    muted: '#737373',
    border: '#d4d4d4',
    accent: '#525252',
    accentSoft: '#e5e5e5',
    // Node text - always dark
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    nodeBg: '#ffffff', // Clean white
    // Neutral theme - subtle grays with slight tints
    agent: '#f0f4f8',
    service: '#f8f4f0',
    tool: '#f0f8f0',
    repo: '#f0f8f8',
    queue: '#f8f6f0',
    storage: '#f4f0f8',
    domain: '#f8f0f6',
    eventbus: '#f0f6f8',
    buttonBg: '#ffffff',
    buttonInk: '#333333',
  },
  blueprint: {
    bg: '#0f172a', // Slate 900 - deep blue canvas
    bgSubtle: '#1e293b', // Slate 800
    panel: '#1e293b', // Slate 800
    ink: '#f8fafc', // Slate 50 - light for panels
    muted: '#94a3b8', // Slate 400
    border: '#475569', // Slate 600
    accent: '#38bdf8', // Sky 400
    accentSoft: '#0c4a6e', // Sky 900
    // Node text - Blueprint uses light text on dark nodes
    nodeInk: '#f8fafc', // Slate 50
    nodeMuted: '#cbd5e1', // Slate 300
    nodeBg: '#334155', // Slate 700 - Lighter than canvas (#0f172a) and panel (#1e293b) for depth
    // Blueprint theme - light nodes that pop on dark canvas
    // Actually, Blueprint uses styled cards. If nodeBg is dark, these "type colors" might be used for badges.
    // Let's keep them as accent pops.
    agent: '#e0f2fe', // Sky 100
    service: '#fef3c7', // Amber 100
    tool: '#d1fae5', // Emerald 100
    repo: '#e0e7ff', // Indigo 100
    queue: '#fce7f3', // Pink 100
    storage: '#ede9fe', // Violet 100
    domain: '#f5f3ff', // Purple 50
    eventbus: '#ecfeff', // Cyan 50
    buttonBg: '#334155', // Slate 700
    buttonInk: '#f8fafc', // Slate 50
  },
  pastel: {
    bg: '#fef3f2',
    bgSubtle: '#fce8e6',
    panel: '#fef8f7',
    ink: '#44403c',
    muted: '#78716c',
    border: '#e7e5e4',
    accent: '#fb7185',
    accentSoft: '#fce7f3',
    // Node text - always dark
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    nodeBg: '#ffffff', // Matches light implementation
    // Pastel theme - softer pastels
    agent: '#dbeafe',
    service: '#fecaca',
    tool: '#bbf7d0',
    repo: '#a5f3fc',
    queue: '#fed7aa',
    storage: '#ddd6fe',
    domain: '#fbcfe8',
    eventbus: '#bae6fd',
    buttonBg: '#ffffff',
    buttonInk: '#44403c',
  },
  tron: {
    bg: '#0a0a0f', // Deep dark background
    bgSubtle: '#1a1a2e', // Slightly lighter dark
    panel: 'rgba(10, 10, 15, 0.9)', // Semi-transparent panel
    ink: '#e2e8f0', // Light text for panels
    muted: '#94a3b8', // Slate 400 for muted text
    border: '#14b8a6', // Teal border
    accent: '#14b8a6', // Teal accent
    accentSoft: 'rgba(20, 184, 166, 0.1)', // Soft teal
    // Node text - light text for Tron's dark nodes
    nodeInk: '#e2e8f0',
    nodeMuted: '#94a3b8',
    nodeBg: 'rgba(10, 10, 15, 0.9)', // Dark semi-transparent
    // Tron theme - light pastels that will glow on dark background
    agent: '#e3f2fd', // Light blue (will have purple glow via CSS)
    service: '#ffe9e3', // Light coral
    tool: '#eef7e8', // Light green
    repo: '#e6f5f5', // Light teal
    queue: '#fff0d4', // Light amber
    storage: '#eae8ff', // Light purple
    domain: '#f5e8f7', // Light magenta
    eventbus: '#f0f9ff', // Light sky
    buttonBg: 'rgba(20, 184, 166, 0.2)', // Teal with transparency
    buttonInk: '#e2e8f0', // Light text
  },
  'tron-music': {
    bg: '#0a0a0f', // Deep dark background
    bgSubtle: '#1a1a2e', // Slightly lighter dark
    panel: 'rgba(10, 10, 15, 0.9)', // Semi-transparent panel
    ink: '#e2e8f0', // Light text for panels
    muted: '#94a3b8', // Slate 400 for muted text
    border: '#14b8a6', // Teal border
    accent: '#14b8a6', // Teal accent
    accentSoft: 'rgba(20, 184, 166, 0.1)', // Soft teal
    // Node text - light text for Tron's dark nodes
    nodeInk: '#e2e8f0',
    nodeMuted: '#94a3b8',
    nodeBg: 'rgba(10, 10, 15, 0.9)', // Dark semi-transparent
    // Tron theme - light pastels that will glow on dark background
    agent: '#e3f2fd', // Light blue (will have purple glow via CSS)
    service: '#ffe9e3', // Light coral
    tool: '#eef7e8', // Light green
    repo: '#e6f5f5', // Light teal
    queue: '#fff0d4', // Light amber
    storage: '#eae8ff', // Light purple
    domain: '#f5e8f7', // Light magenta
    eventbus: '#f0f9ff', // Light sky
    buttonBg: 'rgba(20, 184, 166, 0.2)', // Teal with transparency
    buttonInk: '#e2e8f0', // Light text
  },
}

/**
 * Detect user's preferred color scheme from browser/device settings
 * Uses the prefers-color-scheme media query for accessibility
 * @returns 'dark' if user prefers dark mode, 'light' otherwise
 */
export function detectDeviceThemePreference(): 'dark' | 'light' {
  // Check if running in browser environment
  if (typeof window === 'undefined' || !window.matchMedia) {
    return 'light' // Default fallback for SSR or non-browser environments
  }

  // Use browser API to detect system preference
  // This respects user's accessibility settings and power-saving preferences
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  return prefersDark ? 'dark' : 'light'
}

/**
 * Get the theme to use based on user preferences and fallbacks
 * Priority: (1) Document theme, (2) localStorage, (3) device preference, (4) default
 *
 * @param docTheme - Theme from the document/chart JSON
 * @returns Theme to apply
 */
export function getEffectiveTheme(
  docTheme?: TTheme,
  userThemeOverride?: TTheme | 'system'
): TTheme {
  // 1. Use document theme if specified
  if (docTheme) {
    return docTheme
  }

  // 2. Use user override (from new Preferences system)
  if (userThemeOverride && userThemeOverride !== 'system' && userThemeOverride in THEME_COLORS) {
    return userThemeOverride
  }

  // 3. Fallback: Check localStorage (Legacy/Direct access)
  // Only if no override provided (or system) - but if system is explicitly passed, arguably we should skip localStorage?
  // Copilot goal is to STOP using localStorage.
  // If we pass 'system', we should fall through to device pref.
  // So if override is provided (even 'system'), skip localStorage.
  if (!userThemeOverride) {
    try {
      const stored = localStorage.getItem('diagram-manager.theme') as TTheme | null
      if (stored && stored in THEME_COLORS) {
        return stored
      }
    } catch {
      // localStorage might be disabled or unavailable
    }
  }

  // 4. Detect device preference
  const devicePref = detectDeviceThemePreference()

  // 5. Fallback to light theme
  return devicePref
}

/**
 * Apply theme to the document root for CSS variables
 * This updates CSS custom properties that control the entire UI appearance
 *
 * @param theme - Theme to apply
 */
export function applyThemeToDOM(theme: TTheme): void {
  if (typeof document === 'undefined') return

  const colors = THEME_COLORS[theme]
  const root = document.documentElement

  // Update CSS custom properties for UI
  root.style.setProperty('--bg', colors.bg)
  root.style.setProperty('--bg-subtle', colors.bgSubtle)
  root.style.setProperty('--panel', colors.panel)
  root.style.setProperty('--ink', colors.ink)
  root.style.setProperty('--muted', colors.muted)
  root.style.setProperty('--border', colors.border)
  root.style.setProperty('--accent', colors.accent)
  root.style.setProperty('--accent-soft', colors.accentSoft)
  root.style.setProperty('--btn-bg', colors.buttonBg)
  root.style.setProperty('--btn-ink', colors.buttonInk)

  // Update node-specific text colors (always dark for readability)
  root.style.setProperty('--node-ink', colors.nodeInk)
  root.style.setProperty('--node-muted', colors.nodeMuted)
  root.style.setProperty('--node-bg', colors.nodeBg)

  // Update node type background colors (always light for contrast)
  root.style.setProperty('--agent', colors.agent)
  root.style.setProperty('--service', colors.service)
  root.style.setProperty('--tool', colors.tool)
  root.style.setProperty('--repo', colors.repo)
  root.style.setProperty('--queue', colors.queue)
  root.style.setProperty('--storage', colors.storage)
  root.style.setProperty('--domain', colors.domain)
  root.style.setProperty('--eventbus', colors.eventbus)
  // Note: Theme is NOT persisted to localStorage here.
  // Document theme is stored in the document JSON itself.
  // User app theme preference ('light'/'dark'/'system') is handled by UserPreferencesService.
}

/**
 * Get background pattern configuration for React Flow
 * @param pattern - Background pattern type
 * @returns Configuration object for React Flow Background component
 */
export function getBackgroundConfig(pattern: TBackgroundPattern) {
  switch (pattern) {
    case 'dots':
      return { variant: BackgroundVariant.Dots, gap: 20, size: 1 }
    case 'lines':
      return { variant: BackgroundVariant.Lines, gap: 20 }
    case 'cross':
      return { variant: BackgroundVariant.Cross, gap: 20 }
    case 'none':
      return {}
  }
}

/**
 * Check if color combination has sufficient contrast
 * This is a simplified heuristic using brightness difference, not a full WCAG compliance check
 * For true WCAG 2.1 compliance, use a library that calculates relative luminance and contrast ratios
 *
 * @param foreground - Foreground color (hex)
 * @param background - Background color (hex)
 * @returns true if brightness difference suggests reasonable contrast
 */
export function hasSufficientContrast(foreground: string, background: string): boolean {
  // Simple heuristic - a full implementation would calculate luminance ratios
  // For now, we'll do a basic check of color brightness difference
  const fgBrightness = getBrightness(foreground)
  const bgBrightness = getBrightness(background)
  const diff = Math.abs(fgBrightness - bgBrightness)

  // Require at least 125 difference in brightness (simplified WCAG check)
  return diff >= 125
}

/**
 * Calculate perceived brightness of a color
 * @param hexColor - Color in hex format (#RRGGBB)
 * @returns Brightness value (0-255)
 */
function getBrightness(hexColor: string): number {
  // Remove # if present
  const hex = hexColor.replace('#', '')

  // Parse RGB components
  const r = parseInt(hex.substring(0, 2), 16)
  const g = parseInt(hex.substring(2, 4), 16)
  const b = parseInt(hex.substring(4, 6), 16)

  // Calculate perceived brightness using standard formula
  return (r * 299 + g * 587 + b * 114) / 1000
}

/**
 * Get Mermaid theme configuration based on the global app theme
 * @param appTheme - The current application theme
 * @returns Mermaid theme config object
 */
export function getMermaidThemeConfig(appTheme: TTheme): {
  theme: TMermaidTheme
  darkMode: boolean
  themeVariables?: Record<string, string>
} {
  switch (appTheme) {
    case 'dark':
      return { theme: 'dark', darkMode: true }
    case 'blueprint':
      return {
        theme: 'base',
        darkMode: true,
        themeVariables: {
          darkMode: 'true',
          background: '#1e293b', // Match panel color
          primaryColor: '#334155', // Match nodeBg
          lineColor: '#94a3b8', // Slate 400
          textColor: '#f8fafc', // Slate 50
          mainBkg: '#1e293b',
          nodeBorder: '#10b981', // Teal border
          // Critical: Ensure node text is light on dark background
          primaryTextColor: '#f8fafc',
          secondaryTextColor: '#cbd5e1',
          tertiaryTextColor: '#cbd5e1',
        },
      }
    case 'neutral':
      return { theme: 'neutral', darkMode: false }
    case 'pastel':
      return {
        theme: 'base',
        darkMode: false,
        themeVariables: {
          darkMode: 'false',
          background: '#ffffff',
          mainBkg: '#ffffff',
          primaryColor: '#e3f2fd',
          primaryTextColor: '#44403c', // Critical: Text inside nodes
          secondaryColor: '#fecaca',
          secondaryTextColor: '#44403c',
          tertiaryColor: '#fff',
          tertiaryTextColor: '#44403c',
          textColor: '#44403c',
          lineColor: '#78716c',
          // Explicit Actor/Signal Overrides (Sequence Diagrams)
          actorBkg: '#e3f2fd',
          actorBorder: '#78716c',
          actorTextColor: '#44403c',
          actorLineColor: '#78716c',
          signalColor: '#78716c',
          signalTextColor: '#44403c',
          labelBoxBkgColor: '#ffffff',
          labelBoxBorderColor: '#78716c',
          labelTextColor: '#44403c',
          loopTextColor: '#44403c',
          noteBkgColor: '#fff0d4',
          noteTextColor: '#44403c',
          noteBorderColor: '#78716c',
        },
      } // Light tweaks
    case 'tron':
    case 'tron-music':
      return {
        theme: 'base',
        darkMode: true,
        themeVariables: {
          darkMode: 'true',
          background: '#0a0a0f', // Match Tron background
          primaryColor: 'rgba(10, 10, 15, 0.9)', // Match nodeBg
          lineColor: '#14b8a6', // Teal
          textColor: '#e2e8f0', // Light text
          mainBkg: '#0a0a0f',
          nodeBorder: '#14b8a6', // Teal border
          primaryTextColor: '#e2e8f0',
          secondaryColor: '#1a1a2e',
          secondaryTextColor: '#e2e8f0',
          tertiaryColor: '#0a0a0f',
          tertiaryTextColor: '#e2e8f0',
        },
      }
    case 'light':
    default:
      return { theme: 'default', darkMode: false }
  }
}
