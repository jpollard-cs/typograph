import { z } from 'zod'

const devStressTestRequested =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('devStressTest') === '1'

export const STRESS_TEST_ENABLED = import.meta.env.DEV && devStressTestRequested

const NodeTypeThemeStyleConfig = z.object({
  bgColor: z.string().optional(),
  textColor: z.string().optional(),
  borderColor: z.string().optional(),
})

export const NodeTypeConfig = z.object({
  type: z.string(),
  label: z.string(),
  description: z.string().optional(),
  style: z
    .object({
      bgColor: z.string().optional(),
      textColor: z.string().optional(),
      borderColor: z.string().optional(),
    })
    .optional(),
  themeStyles: z
    .object({
      light: NodeTypeThemeStyleConfig.optional(),
      dark: NodeTypeThemeStyleConfig.optional(),
      neutral: NodeTypeThemeStyleConfig.optional(),
      blueprint: NodeTypeThemeStyleConfig.optional(),
      pastel: NodeTypeThemeStyleConfig.optional(),
      tron: NodeTypeThemeStyleConfig.optional(),
      'tron-music': NodeTypeThemeStyleConfig.optional(),
    })
    .partial()
    .optional(),
  icon: z.string().optional(),
  remoteIcon: z.string().optional(),
})

export const TypographConfig = z.object({
  nodeTypes: z.array(NodeTypeConfig),
  imports: z.array(z.string()).optional(), // TODO: Implement schema imports for portability
})

export type TNodeTypeConfig = z.infer<typeof NodeTypeConfig>
export type TTypographConfig = z.infer<typeof TypographConfig>

export const DEFAULT_CONFIG: TTypographConfig = {
  nodeTypes: [
    {
      type: 'agent',
      label: 'Orchestrator',
      style: { bgColor: '#ffffff', textColor: '#000000' },
      icon: '🔹',
    },
    {
      type: 'service',
      label: 'Service',
      style: { bgColor: '#e3f2fd', textColor: '#0d47a1' },
      icon: '🧩',
    },
    {
      type: 'tool',
      label: 'Tool',
      style: { bgColor: '#f3e5f5', textColor: '#4a148c' },
      icon: '🛠️',
    },
    {
      type: 'repo',
      label: 'Repository',
      style: { bgColor: '#e8f5e9', textColor: '#1b5e20' },
      icon: '📦',
    },
    {
      type: 'queue',
      label: 'Message Queue',
      style: { bgColor: '#fff3e0', textColor: '#e65100' },
      icon: '📬',
    },
    {
      type: 'storage',
      label: 'Vector Store',
      style: { bgColor: '#fbe9e7', textColor: '#bf360c' },
      icon: '💾',
    },
    {
      type: 'domain',
      label: 'Domain Service',
      style: { bgColor: '#f9fbe7', textColor: '#827717' },
      icon: '🏷️',
    },
    {
      type: 'eventbus',
      label: 'Event Bus',
      style: { bgColor: '#eceff1', textColor: '#263238' },
      icon: '⚡',
    },
  ],
}

export async function loadConfig(cwd: string = process.cwd()): Promise<TTypographConfig> {
  // TODO: Implement robust config search up the tree (currently basic implementation)
  // TODO: Implement merging of imported schemas (handling duplicates/overrides)
  // In a real implementation, this would search up the tree for typograph.json
  // For now, we'll just return the default config or try to read from the current directory
  // We need to use dynamic imports or fs/promises which might not be available in the browser bundle
  // so this code should be careful about environment.

  // Since this is for the CLI, we can assume node environment.
  // But we need to be careful if this file is imported in the browser.

  if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    try {
      const fs = await import('fs/promises')
      const path = await import('path')

      let current = cwd
      while (current !== '/') {
        const configPath = path.join(current, 'typograph.json')
        try {
          await fs.access(configPath)
          const content = await fs.readFile(configPath, 'utf-8')
          const raw: unknown = JSON.parse(content)
          return TypographConfig.parse(raw)
        } catch {
          // continue searching
        }
        const parent = path.dirname(current)
        if (parent === current) break
        current = parent
      }
    } catch (e) {
      console.warn('Failed to load config, using default', e)
    }
  }

  return DEFAULT_CONFIG
}
