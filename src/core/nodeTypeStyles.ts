import type { TGraphDoc, TNodeTypeStyle, TTheme, TThemeNodeTypeStyle } from './graphSchema'

type NodeTypeDefinition = NonNullable<NonNullable<TGraphDoc['configuration']>['nodeTypes']>[number]

const STYLE_KEYS: Array<keyof TThemeNodeTypeStyle> = [
  'bgColor',
  'textColor',
  'borderColor',
  'shape',
]

function hasStyleValues(
  style: Partial<TThemeNodeTypeStyle> | undefined
): style is TThemeNodeTypeStyle {
  if (!style) return false
  return STYLE_KEYS.some((key) => style[key] !== undefined)
}

function stripThemeScope(style: TNodeTypeStyle | undefined): TThemeNodeTypeStyle | undefined {
  if (!style) return undefined
  const { themeScope: _legacyThemeScope, ...rest } = style
  return hasStyleValues(rest) ? rest : undefined
}

function mergeStyles(
  base: TThemeNodeTypeStyle | undefined,
  override: TThemeNodeTypeStyle | undefined
): TThemeNodeTypeStyle | undefined {
  const merged = {
    ...(base ?? {}),
    ...(override ?? {}),
  }
  return hasStyleValues(merged) ? merged : undefined
}

function hasThemeStyleOverrides(
  themeStyles: NodeTypeDefinition['themeStyles'] | undefined
): boolean {
  if (!themeStyles) return false
  return Object.values(themeStyles).some((style) => hasStyleValues(style))
}

/**
 * Normalize legacy `style.themeScope` entries into `themeStyles`.
 *
 * This does not merge or deduplicate node type records; it only upgrades each
 * record in place so style semantics are consistent with the new schema.
 */
export function normalizeLegacyScopedNodeTypeStyles(
  nodeTypes: NodeTypeDefinition[] | undefined
): NodeTypeDefinition[] | undefined {
  if (!nodeTypes) return nodeTypes

  let changed = false

  const normalized = nodeTypes.map((typeDef) => {
    const scopedTheme = typeDef.style?.themeScope
    if (!scopedTheme) {
      return typeDef
    }

    changed = true

    const scopedStyle = stripThemeScope(typeDef.style)
    const existingOverride = typeDef.themeStyles?.[scopedTheme]

    const nextThemeOverride = mergeStyles(scopedStyle, existingOverride)
    const nextThemeStyles = {
      ...(typeDef.themeStyles ?? {}),
      ...(nextThemeOverride ? { [scopedTheme]: nextThemeOverride } : {}),
    }

    return {
      ...typeDef,
      style: undefined,
      themeStyles: hasThemeStyleOverrides(nextThemeStyles) ? nextThemeStyles : undefined,
    }
  })

  return changed ? normalized : nodeTypes
}

/**
 * Resolve the effective style for a node type in the active theme.
 *
 * Resolution order:
 * 1) Base style from the last non-scoped definition of this node type.
 * 2) Theme override from `themeStyles[theme]` (last definition wins).
 * 3) Legacy fallback from `style.themeScope === theme` if present.
 */
export function resolveNodeTypeStyle(
  nodeTypes: NodeTypeDefinition[] | undefined,
  nodeType: string | undefined,
  theme: TTheme
): TThemeNodeTypeStyle | undefined {
  if (!nodeTypes || !nodeType) return undefined

  const normalizedNodeTypes = normalizeLegacyScopedNodeTypeStyles(nodeTypes)
  if (!normalizedNodeTypes) return undefined

  const matchingTypes = normalizedNodeTypes.filter((typeDef) => typeDef.type === nodeType)
  if (matchingTypes.length === 0) return undefined

  const reversedMatches = [...matchingTypes].reverse()

  const baseStyle = reversedMatches
    .map((typeDef) => {
      if (typeDef.style?.themeScope) return undefined
      return stripThemeScope(typeDef.style)
    })
    .find(hasStyleValues)

  const themeOverride = reversedMatches
    .map((typeDef) => {
      const fromThemeStyles = typeDef.themeStyles?.[theme]
      if (hasStyleValues(fromThemeStyles)) return fromThemeStyles

      if (typeDef.style?.themeScope === theme) {
        return stripThemeScope(typeDef.style)
      }

      return undefined
    })
    .find(hasStyleValues)

  return mergeStyles(baseStyle, themeOverride)
}
