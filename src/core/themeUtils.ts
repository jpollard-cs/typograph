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
}

/**
 * HINT: Theme definitions with color schemes
 * Each theme provides colors optimized for different use cases and preferences
 */
export const THEME_COLORS: Record<TTheme, ThemeColors> = {
  light: {
    bg: '#fcfbfa',
    panel: '#ffffff',
    ink: '#202124',
    muted: '#667085',
    accent: '#16a34a',
    accentSoft: '#d1fae5'
  },
  dark: {
    bg: '#1a1a1a',
    panel: '#2a2a2a',
    ink: '#e4e4e7',
    muted: '#a1a1aa',
    accent: '#22c55e',
    accentSoft: '#14532d'
  },
  neutral: {
    bg: '#f5f5f5',
    panel: '#fafafa',
    ink: '#333333',
    muted: '#737373',
    accent: '#525252',
    accentSoft: '#e5e5e5'
  },
  blueprint: {
    bg: '#1e3a5f',
    panel: '#2d4a6f',
    ink: '#e0f2fe',
    muted: '#bae6fd',
    accent: '#38bdf8',
    accentSoft: '#0c4a6e'
  },
  pastel: {
    bg: '#fef3f2',
    panel: '#fef8f7',
    ink: '#44403c',
    muted: '#78716c',
    accent: '#fb7185',
    accentSoft: '#fce7f3'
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

  // Update CSS custom properties
  root.style.setProperty('--bg', colors.bg)
  root.style.setProperty('--panel', colors.panel)
  root.style.setProperty('--ink', colors.ink)
  root.style.setProperty('--muted', colors.muted)
  root.style.setProperty('--accent', colors.accent)
  root.style.setProperty('--accent-soft', colors.accentSoft)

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
