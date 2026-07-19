import { BackgroundVariant } from '@xyflow/react'

import { getBuiltinMermaidConfig, getBuiltinThemeColors } from './plugins/themes/builtinThemes'

import type { TBackgroundPattern, TMermaidTheme as GraphMermaidTheme, TTheme } from './graphSchema'
import type { IThemeColorTokens, TAdmonitionKind } from './plugins/types'

export type TMermaidTheme = GraphMermaidTheme
export type ThemeColors = IThemeColorTokens

export interface MermaidAppearanceOverrides {
  mermaidTheme?: TMermaidTheme
  mermaidThemeVariables?: Record<string, string>
}

export const THEME_COLORS: Record<TTheme, ThemeColors> = {
  light: getBuiltinThemeColors('light'),
  dark: getBuiltinThemeColors('dark'),
  neutral: getBuiltinThemeColors('neutral'),
  blueprint: getBuiltinThemeColors('blueprint'),
  pastel: getBuiltinThemeColors('pastel'),
  tron: getBuiltinThemeColors('tron'),
  'tron-music': getBuiltinThemeColors('tron-music'),
}

const ADMONITION_KINDS: readonly TAdmonitionKind[] = [
  'note',
  'tip',
  'info',
  'warning',
  'danger',
  'caution',
]

export function detectDeviceThemePreference(): 'dark' | 'light' {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function getEffectiveTheme(
  docTheme?: TTheme,
  userThemeOverride?: TTheme | 'system'
): TTheme {
  if (docTheme) {
    return docTheme
  }

  if (userThemeOverride && userThemeOverride !== 'system' && userThemeOverride in THEME_COLORS) {
    return userThemeOverride
  }

  if (!userThemeOverride) {
    try {
      const stored = localStorage.getItem('diagram-manager.theme') as TTheme | null
      if (stored && stored in THEME_COLORS) {
        return stored
      }
    } catch {
      // localStorage unavailable
    }
  }

  return detectDeviceThemePreference()
}

export function applyThemeToDOM(theme: TTheme): void {
  if (typeof document === 'undefined') return

  const colors = THEME_COLORS[theme]
  const root = document.documentElement

  root.style.setProperty('--bg', colors.bg)
  root.style.setProperty('--bg-subtle', colors.bgSubtle)
  root.style.setProperty('--panel', colors.panel)
  root.style.setProperty('--ink', colors.ink)
  root.style.setProperty('--muted', colors.muted)
  root.style.setProperty('--border', colors.border)
  root.style.setProperty('--accent', colors.accent)
  root.style.setProperty('--accent-soft', colors.accentSoft)
  root.style.setProperty('--icon-button-active-bg', colors.accentSoft)
  root.style.setProperty('--icon-button-active-ink', colors.accent)
  root.style.setProperty('--icon-button-active-border', colors.accent)
  root.style.setProperty('--btn-bg', colors.buttonBg)
  root.style.setProperty('--btn-ink', colors.buttonInk)

  root.style.setProperty('--node-ink', colors.nodeInk)
  root.style.setProperty('--node-muted', colors.nodeMuted)
  root.style.setProperty('--node-bg', colors.nodeBg)

  root.style.setProperty('--default-node-bg', colors.defaultNodeStyle.bgColor)
  root.style.setProperty('--default-node-text', colors.defaultNodeStyle.textColor)
  root.style.setProperty(
    '--default-node-border',
    colors.defaultNodeStyle.borderColor || colors.border
  )

  root.style.setProperty('--remote-node-bg', colors.remoteNodeStyle.bgColor)
  root.style.setProperty('--remote-node-text', colors.remoteNodeStyle.textColor)
  root.style.setProperty(
    '--remote-node-border',
    colors.remoteNodeStyle.borderColor || colors.accent
  )

  root.style.setProperty('--agent', colors.agent)
  root.style.setProperty('--service', colors.service)
  root.style.setProperty('--tool', colors.tool)
  root.style.setProperty('--repo', colors.repo)
  root.style.setProperty('--queue', colors.queue)
  root.style.setProperty('--storage', colors.storage)
  root.style.setProperty('--domain', colors.domain)
  root.style.setProperty('--eventbus', colors.eventbus)

  colors.chartSeries.forEach((color, index) => {
    root.style.setProperty(`--chart-series-${index + 1}`, color)
  })

  for (const kind of ADMONITION_KINDS) {
    const palette = colors.admonitions[kind]
    root.style.setProperty(`--admonition-${kind}-bg`, palette.bg)
    root.style.setProperty(`--admonition-${kind}-border`, palette.border)
    root.style.setProperty(`--admonition-${kind}-text`, palette.text)
    root.style.setProperty(`--admonition-${kind}-title`, palette.title)
  }
}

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

type RgbaColor = {
  r: number
  g: number
  b: number
  a: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function parseHexColor(color: string): RgbaColor | null {
  const hex = color.replace('#', '').trim()
  if (!/^[0-9a-f]{3,8}$/i.test(hex)) return null

  if (hex.length === 3 || hex.length === 4) {
    const r = parseInt(hex[0] + hex[0], 16)
    const g = parseInt(hex[1] + hex[1], 16)
    const b = parseInt(hex[2] + hex[2], 16)
    const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1
    return { r, g, b, a }
  }

  if (hex.length === 6 || hex.length === 8) {
    const r = parseInt(hex.slice(0, 2), 16)
    const g = parseInt(hex.slice(2, 4), 16)
    const b = parseInt(hex.slice(4, 6), 16)
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
    return { r, g, b, a }
  }

  return null
}

function parseRgbChannel(token: string): number | null {
  const value = token.trim()
  if (!value) return null
  if (value.endsWith('%')) {
    const percent = Number.parseFloat(value.slice(0, -1))
    if (Number.isNaN(percent)) return null
    return clamp((percent / 100) * 255, 0, 255)
  }
  const number = Number.parseFloat(value)
  if (Number.isNaN(number)) return null
  return clamp(number, 0, 255)
}

function parseAlphaChannel(token: string): number | null {
  const value = token.trim()
  if (!value) return null
  if (value.endsWith('%')) {
    const percent = Number.parseFloat(value.slice(0, -1))
    if (Number.isNaN(percent)) return null
    return clamp(percent / 100, 0, 1)
  }
  const number = Number.parseFloat(value)
  if (Number.isNaN(number)) return null
  return clamp(number, 0, 1)
}

function parseRgbFunction(color: string): RgbaColor | null {
  const normalized = color
    .trim()
    .toLowerCase()
    .replace(/\s*\/\s*/g, ',')
  const match = normalized.match(/^rgba?\((.+)\)$/)
  if (!match) return null

  const body = match[1].trim()
  const parts = body.includes(',') ? body.split(',') : body.split(/\s+/)
  if (parts.length < 3) return null

  const r = parseRgbChannel(parts[0])
  const g = parseRgbChannel(parts[1])
  const b = parseRgbChannel(parts[2])
  if (r === null || g === null || b === null) return null

  const alphaToken = parts[3]
  const a = alphaToken === undefined ? 1 : parseAlphaChannel(alphaToken)
  if (a === null) return null

  return { r, g, b, a }
}

function parseColor(color: string): RgbaColor | null {
  const normalized = color.trim().toLowerCase()
  if (!normalized) return null
  if (normalized === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  if (normalized.startsWith('#')) return parseHexColor(normalized)
  if (normalized.startsWith('rgb')) return parseRgbFunction(normalized)
  return null
}

function compositeOverBackground(foreground: RgbaColor, background: RgbaColor): RgbaColor {
  const alpha = foreground.a + background.a * (1 - foreground.a)
  if (alpha <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 }
  }

  const r = (foreground.r * foreground.a + background.r * background.a * (1 - foreground.a)) / alpha
  const g = (foreground.g * foreground.a + background.g * background.a * (1 - foreground.a)) / alpha
  const b = (foreground.b * foreground.a + background.b * background.a * (1 - foreground.a)) / alpha

  return { r, g, b, a: alpha }
}

function toRelativeLuminance(color: RgbaColor): number {
  const toLinear = (channel: number): number => {
    const normalized = channel / 255
    if (normalized <= 0.03928) return normalized / 12.92
    return ((normalized + 0.055) / 1.055) ** 2.4
  }

  const r = toLinear(color.r)
  const g = toLinear(color.g)
  const b = toLinear(color.b)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function normalizeForContrast(color: string, backdrop: string): RgbaColor | null {
  const parsedColor = parseColor(color)
  const parsedBackdrop = parseColor(backdrop)
  if (!parsedColor || !parsedBackdrop) return null

  if (parsedColor.a >= 1) return parsedColor
  return compositeOverBackground(parsedColor, parsedBackdrop)
}

export function getContrastRatio(
  foreground: string,
  background: string,
  backdrop = '#ffffff'
): number {
  const normalizedBackground = normalizeForContrast(background, backdrop)
  if (!normalizedBackground) return 1

  const parsedForeground = parseColor(foreground)
  if (!parsedForeground) return 1

  const normalizedForeground =
    parsedForeground.a >= 1
      ? parsedForeground
      : compositeOverBackground(parsedForeground, normalizedBackground)

  const l1 = toRelativeLuminance(normalizedForeground)
  const l2 = toRelativeLuminance(normalizedBackground)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

export function hasSufficientContrast(foreground: string, background: string): boolean {
  return getContrastRatio(foreground, background) >= 4.5
}

interface ReadableTextColorOptions {
  background: string
  preferred?: string
  fallbacks?: string[]
  lightText?: string
  darkText?: string
  minRatio?: number
  backdrop?: string
}

export function resolveReadableTextColor({
  background,
  preferred,
  fallbacks = [],
  lightText = '#f8fafc',
  darkText = '#111827',
  minRatio = 4.5,
  backdrop = '#ffffff',
}: ReadableTextColorOptions): string {
  const candidates = [preferred, ...fallbacks, darkText, lightText, '#000000', '#ffffff']
    .filter((value): value is string => Boolean(value && value.trim()))
    .map((value) => value.trim())
    .filter((value, index, arr) => arr.indexOf(value) === index)

  if (candidates.length === 0) {
    return darkText
  }

  if (preferred) {
    const preferredRatio = getContrastRatio(preferred, background, backdrop)
    if (preferredRatio >= minRatio) {
      return preferred
    }
  }

  let bestCandidate = candidates[0]
  let bestRatio = -1
  for (const candidate of candidates) {
    const ratio = getContrastRatio(candidate, background, backdrop)
    if (ratio >= minRatio) {
      return candidate
    }
    if (ratio > bestRatio) {
      bestRatio = ratio
      bestCandidate = candidate
    }
  }

  return bestCandidate
}

const NODE_KIND_COLOR_KEY_MAP: Record<
  string,
  keyof Pick<
    ThemeColors,
    'agent' | 'service' | 'tool' | 'repo' | 'queue' | 'storage' | 'domain' | 'eventbus'
  >
> = {
  agent: 'agent',
  service: 'service',
  tool: 'tool',
  repo: 'repo',
  queue: 'queue',
  storage: 'storage',
  domain: 'domain',
  eventbus: 'eventbus',
}

export interface NodeRenderColorOptions {
  theme: TTheme
  kind?: string
  isRemote?: boolean
  bgColor?: string
  textColor?: string
  mutedColor?: string
  borderColor?: string
}

export interface NodeRenderColors {
  bgColor: string
  textColor: string
  mutedColor: string
  borderColor: string
}

export function resolveNodeRenderColors({
  theme,
  kind,
  isRemote = false,
  bgColor,
  textColor,
  mutedColor,
  borderColor,
}: NodeRenderColorOptions): NodeRenderColors {
  const colors = THEME_COLORS[theme]
  const kindKey = kind ? NODE_KIND_COLOR_KEY_MAP[kind] : undefined

  const resolvedBgColor =
    bgColor ||
    (isRemote
      ? colors.remoteNodeStyle.bgColor
      : kindKey
        ? colors[kindKey]
        : colors.defaultNodeStyle.bgColor)

  const preferredTextColor =
    textColor || (isRemote ? colors.remoteNodeStyle.textColor : colors.defaultNodeStyle.textColor)

  const resolvedTextColor = resolveReadableTextColor({
    background: resolvedBgColor,
    preferred: preferredTextColor,
    fallbacks: [colors.nodeInk, colors.ink, '#111827', '#f8fafc'],
    darkText: '#111827',
    lightText: '#f8fafc',
    minRatio: 4.5,
    backdrop: colors.bg,
  })

  const resolvedMutedColor = resolveReadableTextColor({
    background: resolvedBgColor,
    preferred: mutedColor || colors.nodeMuted,
    fallbacks: [colors.muted, resolvedTextColor],
    darkText: '#475569',
    lightText: '#cbd5e1',
    minRatio: 3,
    backdrop: colors.bg,
  })

  const resolvedBorderColor =
    borderColor ||
    (isRemote
      ? colors.remoteNodeStyle.borderColor || colors.border
      : colors.defaultNodeStyle.borderColor || colors.border)

  return {
    bgColor: resolvedBgColor,
    textColor: resolvedTextColor,
    mutedColor: resolvedMutedColor,
    borderColor: resolvedBorderColor,
  }
}

export function getMermaidThemeConfig(appTheme: TTheme): {
  theme: TMermaidTheme
  darkMode: boolean
  themeVariables?: Record<string, string>
} {
  return getBuiltinMermaidConfig(appTheme)
}

export function resolveMermaidAppearanceConfig(
  appTheme: TTheme,
  appearance?: MermaidAppearanceOverrides
): {
  theme: TMermaidTheme
  darkMode: boolean
  themeVariables?: Record<string, string>
} {
  const defaults = getMermaidThemeConfig(appTheme)

  return {
    theme: appearance?.mermaidTheme || defaults.theme,
    darkMode: defaults.darkMode,
    themeVariables: appearance?.mermaidThemeVariables || defaults.themeVariables,
  }
}
