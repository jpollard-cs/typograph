import type {
  TNodeTypeDefinition,
  TNodeTypeStyle,
  TNodeTypeThemeStyles,
  TTheme,
  TThemeNodeTypeStyle,
} from '../graphSchema'
import type { ResolvedTypeDefinition } from './resolver'

const THEMES: readonly TTheme[] = [
  'light',
  'dark',
  'neutral',
  'blueprint',
  'pastel',
  'tron',
  'tron-music',
]

type PackStyle = NonNullable<
  NonNullable<ResolvedTypeDefinition['definition']['appearance']>['style']
>

function materializeStyle(style: PackStyle | undefined): TNodeTypeStyle | undefined {
  if (!style) return undefined

  return {
    bgColor: style.bgColor,
    textColor: style.textColor,
    borderColor: style.borderColor,
    shape: style.shape,
  }
}

function materializeThemeStyles(
  themeStyles: NonNullable<ResolvedTypeDefinition['definition']['appearance']>['themeStyles']
): TNodeTypeThemeStyles | undefined {
  if (!themeStyles) return undefined

  const materialized: TNodeTypeThemeStyles = {}
  THEMES.forEach((theme) => {
    const style = themeStyles[theme]
    if (!style) return

    const resolvedStyle: TThemeNodeTypeStyle = {
      bgColor: style.bgColor,
      textColor: style.textColor,
      borderColor: style.borderColor,
      shape: style.shape,
    }
    materialized[theme] = resolvedStyle
  })

  return Object.keys(materialized).length > 0 ? materialized : undefined
}

export function materializeTypeDefinitions(
  types: readonly ResolvedTypeDefinition[]
): TNodeTypeDefinition[] {
  return types.map(({ id, definition }) => ({
    type: id,
    label: definition.label,
    traits: definition.traits,
    propertiesSchema: definition.propertiesSchema,
    icon: definition.appearance?.icon,
    style: materializeStyle(definition.appearance?.style),
    themeStyles: materializeThemeStyles(definition.appearance?.themeStyles),
  }))
}

export function mergeTypeDefinitions(
  resolved: readonly TNodeTypeDefinition[],
  documentLocal: readonly TNodeTypeDefinition[] = []
): TNodeTypeDefinition[] {
  const localIds = new Set(documentLocal.map((definition) => definition.type))
  return [...documentLocal, ...resolved.filter((definition) => !localIds.has(definition.type))]
}
