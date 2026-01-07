import { MermaidThemeEnum, TMermaidTheme } from './graphSchema'

export function isMermaidTheme(value: unknown): value is TMermaidTheme {
  const result = MermaidThemeEnum.safeParse(value)
  return result.success
}
