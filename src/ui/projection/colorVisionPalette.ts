import type { TTheme } from '../../core/graphSchema'
import type { ColorVisionMode } from '../../services/preferences'

interface NodeColorInputs {
  bgColor: string | undefined
  borderColor: string | undefined
  textColor: string | undefined
}

interface ColorVisionPaletteEntry {
  dark: { background: string; border: string }
  light: { background: string; border: string }
}

type AlternateColorVisionMode = Exclude<ColorVisionMode, 'default'>

const COLOR_VISION_PALETTES: Record<AlternateColorVisionMode, readonly ColorVisionPaletteEntry[]> =
  {
    'red-green': [
      {
        light: { background: '#dbeafe', border: '#2563eb' },
        dark: { background: '#172554', border: '#60a5fa' },
      },
      {
        light: { background: '#ffedd5', border: '#c2410c' },
        dark: { background: '#431407', border: '#fb923c' },
      },
      {
        light: { background: '#ede9fe', border: '#7c3aed' },
        dark: { background: '#2e1065', border: '#c084fc' },
      },
      {
        light: { background: '#cffafe', border: '#0e7490' },
        dark: { background: '#083344', border: '#22d3ee' },
      },
      {
        light: { background: '#fef3c7', border: '#a16207' },
        dark: { background: '#451a03', border: '#fbbf24' },
      },
      {
        light: { background: '#fce7f3', border: '#be185d' },
        dark: { background: '#500724', border: '#f472b6' },
      },
      {
        light: { background: '#e2e8f0', border: '#475569' },
        dark: { background: '#1e293b', border: '#94a3b8' },
      },
      {
        light: { background: '#ccfbf1', border: '#0f766e' },
        dark: { background: '#042f2e', border: '#2dd4bf' },
      },
    ],
    'blue-yellow': [
      {
        light: { background: '#fee2e2', border: '#b91c1c' },
        dark: { background: '#450a0a', border: '#f87171' },
      },
      {
        light: { background: '#dcfce7', border: '#15803d' },
        dark: { background: '#052e16', border: '#4ade80' },
      },
      {
        light: { background: '#fce7f3', border: '#be185d' },
        dark: { background: '#500724', border: '#f472b6' },
      },
      {
        light: { background: '#e5e7eb', border: '#374151' },
        dark: { background: '#111827', border: '#9ca3af' },
      },
      {
        light: { background: '#ffedd5', border: '#c2410c' },
        dark: { background: '#431407', border: '#fb923c' },
      },
      {
        light: { background: '#f3e8ff', border: '#7e22ce' },
        dark: { background: '#3b0764', border: '#c084fc' },
      },
      {
        light: { background: '#ccfbf1', border: '#0f766e' },
        dark: { background: '#042f2e', border: '#2dd4bf' },
      },
      {
        light: { background: '#f1f5f9', border: '#64748b' },
        dark: { background: '#1e293b', border: '#cbd5e1' },
      },
    ],
  }

const DARK_THEMES = new Set<TTheme>(['dark', 'blueprint', 'tron', 'tron-music'])

function stablePaletteIndex(kind: string, paletteSize: number): number {
  let hash = 2166136261
  for (let index = 0; index < kind.length; index += 1) {
    hash ^= kind.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) % paletteSize
}

export function projectNodeColorsForVision({
  colors,
  isRemote,
  kind,
  mode,
  theme,
}: {
  colors: NodeColorInputs
  isRemote: boolean
  kind: string
  mode: ColorVisionMode
  theme: TTheme
}): NodeColorInputs {
  if (mode === 'default' || isRemote) return colors

  const palette = COLOR_VISION_PALETTES[mode]
  const entry = palette[stablePaletteIndex(kind, palette.length)]
  const variant = DARK_THEMES.has(theme) ? entry.dark : entry.light

  return {
    ...colors,
    bgColor: variant.background,
    borderColor: variant.border,
  }
}
