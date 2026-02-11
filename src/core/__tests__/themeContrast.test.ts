import { describe, expect, it } from 'vitest'

import { BUILTIN_THEME_COLORS, BUILTIN_THEME_MERMAID } from '../plugins/themes/builtinThemes'
import { getContrastRatio, resolveNodeRenderColors } from '../themeUtils'

import type { TTheme } from '../graphSchema'

const BUILTIN_THEME_IDS = Object.keys(BUILTIN_THEME_COLORS) as TTheme[]
const NODE_KINDS = ['agent', 'service', 'tool', 'repo', 'queue', 'storage', 'domain', 'eventbus']
const ADMONITION_KINDS = ['note', 'tip', 'info', 'warning', 'danger', 'caution'] as const

function expectContrastAtLeast(
  foreground: string,
  background: string,
  minimum: number,
  label: string,
  backdrop = '#ffffff'
) {
  const ratio = getContrastRatio(foreground, background, backdrop)
  expect(ratio, `${label} (${foreground} on ${background})`).toBeGreaterThanOrEqual(minimum)
}

describe('theme contrast safety', () => {
  it('keeps default and remote node styles readable across all built-in themes', () => {
    for (const theme of BUILTIN_THEME_IDS) {
      const colors = BUILTIN_THEME_COLORS[theme]
      expectContrastAtLeast(
        colors.defaultNodeStyle.textColor,
        colors.defaultNodeStyle.bgColor,
        4.5,
        `${theme} default node text`,
        colors.bg
      )
      expectContrastAtLeast(
        colors.remoteNodeStyle.textColor,
        colors.remoteNodeStyle.bgColor,
        4.5,
        `${theme} remote node text`,
        colors.bg
      )
    }
  })

  it('resolves readable node text for every built-in theme and kind', () => {
    for (const theme of BUILTIN_THEME_IDS) {
      const backdrop = BUILTIN_THEME_COLORS[theme].bg

      for (const kind of NODE_KINDS) {
        const resolved = resolveNodeRenderColors({ theme, kind })
        expectContrastAtLeast(
          resolved.textColor,
          resolved.bgColor,
          4.5,
          `${theme} ${kind} node text`,
          backdrop
        )
        expectContrastAtLeast(
          resolved.mutedColor,
          resolved.bgColor,
          3,
          `${theme} ${kind} node muted text`,
          backdrop
        )
      }
    }
  })

  it('enforces contrast even when a custom text override is unreadable', () => {
    for (const theme of BUILTIN_THEME_IDS) {
      const colors = BUILTIN_THEME_COLORS[theme]
      const resolved = resolveNodeRenderColors({
        theme,
        bgColor: colors.defaultNodeStyle.bgColor,
        textColor: colors.defaultNodeStyle.bgColor,
      })

      expectContrastAtLeast(
        resolved.textColor,
        resolved.bgColor,
        4.5,
        `${theme} fallback from bad custom text`,
        colors.bg
      )
    }
  })

  it('keeps Mermaid text/background pairs readable for built-in themes with custom vars', () => {
    for (const theme of BUILTIN_THEME_IDS) {
      const mermaid = BUILTIN_THEME_MERMAID[theme]
      const vars = mermaid.themeVariables
      if (!vars) continue

      const checks: Array<{ fg?: string; bg?: string; label: string }> = [
        { fg: vars.primaryTextColor, bg: vars.mainBkg, label: 'flowchart node text' },
        { fg: vars.actorTextColor, bg: vars.actorBkg, label: 'sequence actor text' },
        { fg: vars.labelTextColor, bg: vars.labelBoxBkgColor, label: 'sequence label text' },
        { fg: vars.textColor, bg: vars.background, label: 'diagram background text' },
      ]

      for (const check of checks) {
        if (!check.fg || !check.bg) continue
        expectContrastAtLeast(check.fg, check.bg, 4.5, `${theme} mermaid ${check.label}`)
      }
    }
  })

  it('keeps admonition title and body text readable across built-in themes', () => {
    for (const theme of BUILTIN_THEME_IDS) {
      const backdrop = BUILTIN_THEME_COLORS[theme].bg
      const admonitions = BUILTIN_THEME_COLORS[theme].admonitions

      for (const kind of ADMONITION_KINDS) {
        const palette = admonitions[kind]
        expectContrastAtLeast(
          palette.text,
          palette.bg,
          4.5,
          `${theme} ${kind} admonition body`,
          backdrop
        )
        expectContrastAtLeast(
          palette.title,
          palette.bg,
          4.5,
          `${theme} ${kind} admonition title`,
          backdrop
        )
      }
    }
  })
})
