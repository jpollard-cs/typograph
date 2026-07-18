import type { TMermaidTheme } from '../graphSchema'

export interface MermaidLayoutPlan {
  readonly explicitElkRequest: boolean
  readonly needsElkSupport: boolean
  readonly shouldDefaultFlowchartToElk: boolean
  readonly source: string
}

interface MermaidLayoutRegistry {
  registerLayoutLoaders(loaders: never): void
}

let elkLayoutReady: boolean | null = null
let elkLayoutPromise: Promise<boolean> | null = null

function stripLeadingMermaidFrontmatter(source: string): string {
  if (!source.startsWith('---')) return source
  const closingMatch = source.match(/^---\s*\n[\s\S]*?\n---\s*\n?/)
  if (!closingMatch) return source
  return source.slice(closingMatch[0].length).trimStart()
}

function isFlowchartDiagram(source: string): boolean {
  const declarationSource = stripLeadingMermaidFrontmatter(source)
  return /^\s*(graph|flowchart|flowchart-elk)\b/m.test(declarationSource)
}

function hasExplicitFlowchartLayoutConfig(source: string): boolean {
  return (
    /^\s*flowchart-elk\b/m.test(source) ||
    /^\s*layout\s*:/im.test(source) ||
    /\bdefaultRenderer\s*:/i.test(source)
  )
}

function hasMermaidDiagramDeclaration(source: string): boolean {
  const declarationSource = stripLeadingMermaidFrontmatter(source)
  return /^\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|quadrantChart|requirementDiagram|c4Context)\b/m.test(
    declarationSource
  )
}

function requestsElkLayout(source: string): boolean {
  return (
    /^\s*flowchart-elk\b/m.test(source) ||
    /\blayout\s*:\s*elk\b/i.test(source) ||
    /\bdefaultRenderer\s*:\s*elk\b/i.test(source)
  )
}

function fallbackElkLayoutToDagre(source: string): string {
  return source
    .replace(/^\s*flowchart-elk\b/gim, (value) => value.replace(/flowchart-elk/i, 'flowchart'))
    .replace(/\blayout\s*:\s*elk\b/gi, (value) => value.replace(/elk/i, 'dagre'))
    .replace(/\bdefaultRenderer\s*:\s*elk\b/gi, (value) => value.replace(/elk/i, 'dagre-wrapper'))
}

function appendThemeInitDirective(
  source: string,
  options: {
    theme: TMermaidTheme
    themeVariables?: Record<string, string>
    darkMode: boolean
    flowchartDefaultRenderer?: 'elk'
  }
): string {
  const init: Record<string, unknown> = {
    theme: options.theme,
    darkMode: options.darkMode,
  }
  if (options.themeVariables && Object.keys(options.themeVariables).length > 0) {
    init.themeVariables = options.themeVariables
  }
  if (options.flowchartDefaultRenderer) {
    init.flowchart = { defaultRenderer: options.flowchartDefaultRenderer }
  }
  return `${source.trimEnd()}\n%%{init: ${JSON.stringify(init)}}%%`
}

export function normalizeMermaidSource(source: string): string {
  let normalized = source.trim()
  if (/^mermaid(?:\s|$)/.test(normalized)) {
    normalized = normalized.slice('mermaid'.length).trim()
  }
  if (
    !hasMermaidDiagramDeclaration(normalized) &&
    (normalized.includes('-->') || normalized.includes('---'))
  ) {
    normalized = `graph TD\n${normalized}`
  }
  return normalized
}

export function planMermaidLayout(source: string): MermaidLayoutPlan {
  const explicitElkRequest = requestsElkLayout(source)
  const shouldDefaultFlowchartToElk =
    isFlowchartDiagram(source) && !hasExplicitFlowchartLayoutConfig(source)
  return {
    explicitElkRequest,
    needsElkSupport: explicitElkRequest || shouldDefaultFlowchartToElk,
    shouldDefaultFlowchartToElk,
    source,
  }
}

export function prepareMermaidRenderSource({
  darkMode,
  hasElkLayout,
  plan,
  theme,
  themeVariables,
}: {
  darkMode: boolean
  hasElkLayout: boolean
  plan: MermaidLayoutPlan
  theme: TMermaidTheme
  themeVariables?: Record<string, string>
}): string {
  const source =
    plan.explicitElkRequest && !hasElkLayout ? fallbackElkLayoutToDagre(plan.source) : plan.source
  return appendThemeInitDirective(source, {
    theme,
    themeVariables,
    darkMode,
    flowchartDefaultRenderer: plan.shouldDefaultFlowchartToElk && hasElkLayout ? 'elk' : undefined,
  })
}

export async function ensureMermaidElkLayout(registry: MermaidLayoutRegistry): Promise<boolean> {
  if (elkLayoutReady !== null) return elkLayoutReady
  if (elkLayoutPromise) return elkLayoutPromise

  elkLayoutPromise = (async () => {
    try {
      const module = await import('@mermaid-js/layout-elk')
      const candidate = module as
        { default?: unknown; layoutLoaders?: unknown; loaders?: unknown } | undefined
      const loaders =
        (Array.isArray(candidate?.default) ? candidate.default : null) ||
        (Array.isArray(candidate?.layoutLoaders) ? candidate.layoutLoaders : null) ||
        (Array.isArray(candidate?.loaders) ? candidate.loaders : null) ||
        (Array.isArray(module) ? module : null)

      if (!loaders?.length) {
        elkLayoutReady = false
        return false
      }

      registry.registerLayoutLoaders(loaders as never)
      elkLayoutReady = true
      return true
    } catch {
      elkLayoutReady = false
      return false
    } finally {
      elkLayoutPromise = null
    }
  })()

  return elkLayoutPromise
}

export function resetMermaidElkLayoutCacheForTests(): void {
  elkLayoutReady = null
  elkLayoutPromise = null
}
