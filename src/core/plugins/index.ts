// Export types
export * from './types'
export * from './registry'

// Export built-in plugins
export { JsonExportPlugin } from './exporters/jsonExporter'
export { SnapshotExportPlugin } from './exporters/snapshotExporter'
export { HtmlExportPlugin } from './exporters/htmlExporter'
export { PrettierCodeBlockFormatterPlugin } from './formatters/prettierCodeFormatter'
export { JsonImportPlugin } from './importers/jsonImporter'

// Export example plugins (not registered by default)
export { MermaidExportPlugin } from './examples/mermaidExporter'

// Setup default plugins
// import { HtmlExportPlugin } from './exporters/htmlExporter'
import { JsonExportPlugin } from './exporters/jsonExporter'
import { SnapshotExportPlugin } from './exporters/snapshotExporter'
import { PrettierCodeBlockFormatterPlugin } from './formatters/prettierCodeFormatter'
import { JsonImportPlugin } from './importers/jsonImporter'
import { pluginRegistry } from './registry'
import { BUILTIN_THEME_PLUGINS } from './themes/builtinThemes'

/**
 * Register all built-in plugins
 */
export function registerBuiltinPlugins(): void {
  // Export plugins
  pluginRegistry.registerExportPlugin(new JsonExportPlugin())
  pluginRegistry.registerExportPlugin(new SnapshotExportPlugin())
  // pluginRegistry.registerExportPlugin(new HtmlExportPlugin())

  // Import plugins
  pluginRegistry.registerImportPlugin(new JsonImportPlugin())

  // Code formatters
  pluginRegistry.registerCodeBlockFormatterPlugin(new PrettierCodeBlockFormatterPlugin())

  // Theme plugins
  BUILTIN_THEME_PLUGINS.forEach((plugin) => {
    pluginRegistry.registerThemePlugin(plugin)
  })
}

/**
 * Register example plugins for demo/GitHub Pages builds
 * Controlled by VITE_ENABLE_DEMO_PLUGINS environment variable
 */
export async function registerDemoPlugins(): Promise<void> {
  // Only load example plugins if explicitly enabled or in DEV mode
  if (import.meta.env.VITE_ENABLE_DEMO_PLUGINS === 'true' || import.meta.env.DEV) {
    try {
      const { MermaidExportPlugin } = await import('./examples/mermaidExporter')
      pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
      console.info('Demo plugins enabled: Mermaid export plugin registered')
    } catch (e) {
      console.error('Failed to load demo plugins', e)
    }
  }
}

// Auto-register built-in plugins removed in favor of top-level await in main.tsx

// Auto-register demo plugins moved to App initialization to ensure UI sync
