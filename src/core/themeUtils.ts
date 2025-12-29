import type { TTheme, TBackgroundPattern } from './graphSchema'

// Import BackgroundVariant enum from @xyflow/react
// This provides the enum values (Dots, Lines, Cross) for background pattern configuration
import { BackgroundVariant } from '@xyflow/react'

/**
 * Theme colors and CSS variables for each theme mode
 */
export interface ThemeColors {
  /** Background color for the canvas */
  bg: string
  /** Panel background color */
  panel: string
  /** Primary text color */
  ink: string
  /** Muted/secondary text color */
  muted: string
  /** Accent color for interactive elements */
  accent: string
  /** Soft accent for backgrounds */
  accentSoft: string

  // Node-specific colors (always ensure good contrast)
  /** Node text color - always dark for readability on light node backgrounds */
  nodeInk: string
  /** Node muted text color */
  nodeMuted: string

  // Node type colors (always light/pastel for readability)
  agent: string
  service: string
  tool: string
  repo: string
  queue: string
  storage: string
  domain: string
  eventbus: string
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
  agent: '#e3f2fd',    // Light blue
  service: '#ffe9e3',  // Light coral
  tool: '#eef7e8',     // Light green
  repo: '#e6f5f5',     // Light teal
  queue: '#fff0d4',    // Light amber
  storage: '#eae8ff',  // Light purple
  domain: '#f5e8f7',   // Light magenta
  eventbus: '#f0f9ff'  // Light sky
}

/**
 * Node text colors - always dark for readability
 * These are used for text inside nodes regardless of theme
 */
const NODE_TEXT_COLORS = {
  ink: '#202124',      // Dark text for node labels
  muted: '#5f6368'     // Muted dark for secondary text
}

export const THEME_COLORS: Record<TTheme, ThemeColors> = {
  light: {
    bg: '#fcfbfa',
    panel: '#ffffff',
    ink: '#202124',
    muted: '#667085',
    accent: '#16a34a',
    accentSoft: '#d1fae5',
    // Node text - always dark
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    // Light theme node colors (pastels)
    ...LIGHT_NODE_COLORS
  },
  dark: {
    bg: '#1a1a1a',
    panel: '#2a2a2a',
    ink: '#e4e4e7',
    muted: '#a1a1aa',
    accent: '#22c55e',
    accentSoft: '#14532d',
    // Node text - always dark (nodes stay light even in dark mode)
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    // Dark theme still uses light node colors for contrast on dark canvas
    ...LIGHT_NODE_COLORS
  },
  neutral: {
    bg: '#f5f5f5',
    panel: '#fafafa',
    ink: '#333333',
    muted: '#737373',
    accent: '#525252',
    accentSoft: '#e5e5e5',
    // Node text - always dark
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    // Neutral theme - subtle grays with slight tints
    agent: '#f0f4f8',
    service: '#f8f4f0',
    tool: '#f0f8f0',
    repo: '#f0f8f8',
    queue: '#f8f6f0',
    storage: '#f4f0f8',
    domain: '#f8f0f6',
    eventbus: '#f0f6f8'
  },
  blueprint: {
    bg: '#0f172a',     // Slate 900 - deep blue canvas
    panel: '#1e293b',  // Slate 800
    ink: '#f8fafc',    // Slate 50 - light for panels
    muted: '#94a3b8',  // Slate 400
    accent: '#38bdf8', // Sky 400
    accentSoft: '#0c4a6e', // Sky 900
    // Node text - always dark (blueprint nodes are light cards on dark canvas)
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    // Blueprint theme - light nodes that pop on dark canvas
    agent: '#e0f2fe',    // Sky 100
    service: '#fef3c7',  // Amber 100
    tool: '#d1fae5',     // Emerald 100
    repo: '#e0e7ff',     // Indigo 100
    queue: '#fce7f3',    // Pink 100
    storage: '#ede9fe',  // Violet 100
    domain: '#f5f3ff',   // Purple 50
    eventbus: '#ecfeff'  // Cyan 50
  },
  pastel: {
    bg: '#fef3f2',
    panel: '#fef8f7',
    ink: '#44403c',
    muted: '#78716c',
    accent: '#fb7185',
    accentSoft: '#fce7f3',
    // Node text - always dark
    nodeInk: NODE_TEXT_COLORS.ink,
    nodeMuted: NODE_TEXT_COLORS.muted,
    // Pastel theme - softer pastels
    agent: '#dbeafe',
    service: '#fecaca',
    tool: '#bbf7d0',
    repo: '#a5f3fc',
    queue: '#fed7aa',
    storage: '#ddd6fe',
    domain: '#fbcfe8',
    eventbus: '#bae6fd'
  }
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
export function getEffectiveTheme(docTheme?: TTheme): TTheme {
  // 1. Use document theme if specified
  if (docTheme) {
    return docTheme
  }

  // 2. Check localStorage for user override
  try {
    const stored = localStorage.getItem('diagram-manager.theme') as TTheme | null
    if (stored && stored in THEME_COLORS) {
      return stored
    }
  } catch {
    // localStorage might be disabled or unavailable
  }

  // 3. Detect device preference
  const devicePref = detectDeviceThemePreference()

  // 4. Fallback to light theme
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
  root.style.setProperty('--panel', colors.panel)
  root.style.setProperty('--ink', colors.ink)
  root.style.setProperty('--muted', colors.muted)
  root.style.setProperty('--accent', colors.accent)
  root.style.setProperty('--accent-soft', colors.accentSoft)

  // Update node-specific text colors (always dark for readability)
  root.style.setProperty('--node-ink', colors.nodeInk)
  root.style.setProperty('--node-muted', colors.nodeMuted)

  // Update node type background colors (always light for contrast)
  root.style.setProperty('--agent', colors.agent)
  root.style.setProperty('--service', colors.service)
  root.style.setProperty('--tool', colors.tool)
  root.style.setProperty('--repo', colors.repo)
  root.style.setProperty('--queue', colors.queue)
  root.style.setProperty('--storage', colors.storage)
  root.style.setProperty('--domain', colors.domain)
  root.style.setProperty('--eventbus', colors.eventbus)

  // Store in localStorage for persistence across sessions
  try {
    localStorage.setItem('diagram-manager.theme', theme)
  } catch {
    // Ignore localStorage errors
  }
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
