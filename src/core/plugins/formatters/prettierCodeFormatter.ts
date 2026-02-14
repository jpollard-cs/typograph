import type { ICodeBlockFormatterPlugin } from '../types'
import type { BuiltInParserName } from 'prettier'

type SupportedParser =
  | 'babel'
  | 'typescript'
  | 'json'
  | 'json5'
  | 'css'
  | 'scss'
  | 'less'
  | 'html'
  | 'markdown'
  | 'mdx'
  | 'yaml'
  | 'graphql'

type PrettierPluginModule = {
  default?: unknown
}

type PrettierRuntime = {
  format: (source: string, options: Record<string, unknown>) => Promise<string> | string
  plugins: {
    babel: unknown
    estree: unknown
    typescript: unknown
    postcss: unknown
    html: unknown
    markdown: unknown
    yaml: unknown
    graphql: unknown
  }
}

const PRETTIER_PARSER_BY_LANGUAGE: Record<string, SupportedParser> = {
  // JavaScript / TypeScript
  javascript: 'babel',
  js: 'babel',
  jsx: 'babel',
  mjs: 'babel',
  cjs: 'babel',
  typescript: 'typescript',
  ts: 'typescript',
  tsx: 'typescript',

  // JSON data
  json: 'json',
  json5: 'json5',
  jsonc: 'json5',

  // Styles
  css: 'css',
  scss: 'scss',
  less: 'less',

  // Markup / docs
  html: 'html',
  xml: 'html',
  markdown: 'markdown',
  md: 'markdown',
  mdx: 'mdx',

  // Data formats
  yaml: 'yaml',
  yml: 'yaml',
  graphql: 'graphql',
  gql: 'graphql',
}

function unwrapDefault<T>(moduleValue: T | PrettierPluginModule): T {
  if (typeof moduleValue === 'object' && moduleValue !== null && 'default' in moduleValue) {
    const maybeDefault = Reflect.get(moduleValue, 'default')
    if (typeof maybeDefault !== 'undefined') {
      return maybeDefault as T
    }
  }
  return moduleValue as T
}

let cachedRuntimePromise: Promise<PrettierRuntime> | null = null

async function loadPrettierRuntime(): Promise<PrettierRuntime> {
  if (!cachedRuntimePromise) {
    cachedRuntimePromise = (async () => {
      const [
        standaloneModule,
        babelModule,
        estreeModule,
        typescriptModule,
        postcssModule,
        htmlModule,
        markdownModule,
        yamlModule,
        graphqlModule,
      ] = await Promise.all([
        import('prettier/standalone'),
        import('prettier/plugins/babel'),
        import('prettier/plugins/estree'),
        import('prettier/plugins/typescript'),
        import('prettier/plugins/postcss'),
        import('prettier/plugins/html'),
        import('prettier/plugins/markdown'),
        import('prettier/plugins/yaml'),
        import('prettier/plugins/graphql'),
      ])

      const standalone = unwrapDefault(standaloneModule)
      const formatFunction = (standalone as { format: PrettierRuntime['format'] }).format
      if (typeof formatFunction !== 'function') {
        throw new Error('Prettier standalone formatter is unavailable')
      }

      return {
        format: formatFunction,
        plugins: {
          babel: unwrapDefault(babelModule),
          estree: unwrapDefault(estreeModule),
          typescript: unwrapDefault(typescriptModule),
          postcss: unwrapDefault(postcssModule),
          html: unwrapDefault(htmlModule),
          markdown: unwrapDefault(markdownModule),
          yaml: unwrapDefault(yamlModule),
          graphql: unwrapDefault(graphqlModule),
        },
      }
    })()
  }
  return cachedRuntimePromise
}

function resolveParser(language: string): SupportedParser | null {
  const normalized = language.trim().toLowerCase()
  if (!normalized) return null
  return PRETTIER_PARSER_BY_LANGUAGE[normalized] ?? null
}

function resolvePluginsForParser(parser: SupportedParser, runtime: PrettierRuntime): unknown[] {
  switch (parser) {
    case 'babel':
    case 'json':
    case 'json5':
      return [runtime.plugins.babel, runtime.plugins.estree]
    case 'typescript':
      return [runtime.plugins.typescript, runtime.plugins.estree]
    case 'css':
    case 'scss':
    case 'less':
      return [runtime.plugins.postcss]
    case 'html':
      return [runtime.plugins.html]
    case 'markdown':
    case 'mdx':
      return [runtime.plugins.markdown]
    case 'yaml':
      return [runtime.plugins.yaml]
    case 'graphql':
      return [runtime.plugins.graphql]
    default:
      return []
  }
}

export class PrettierCodeBlockFormatterPlugin implements ICodeBlockFormatterPlugin {
  id = 'prettier-common'
  label = 'Prettier formatter'
  languages = Object.keys(PRETTIER_PARSER_BY_LANGUAGE)

  canFormat(language: string): boolean {
    return resolveParser(language) !== null
  }

  async format(source: string, context: { language: string }): Promise<string> {
    const parser = resolveParser(context.language)
    if (!parser) {
      throw new Error(`No formatter parser available for language "${context.language}"`)
    }

    const runtime = await loadPrettierRuntime()
    const plugins = resolvePluginsForParser(parser, runtime)
    const formatted = await runtime.format(source, {
      parser: parser as BuiltInParserName,
      plugins,
      trailingComma: 'all',
      singleQuote: true,
      printWidth: 100,
      tabWidth: 2,
      useTabs: false,
      proseWrap: 'preserve',
    })
    return formatted.replace(/\r\n/g, '\n').replace(/\n$/, '')
  }
}
