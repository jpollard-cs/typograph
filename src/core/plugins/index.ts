// Export types
export * from './types'
export * from './registry'

// Export built-in plugins
export { JsonExportPlugin } from './exporters/jsonExporter'
export { SnapshotExportPlugin } from './exporters/snapshotExporter'
export { HtmlExportPlugin } from './exporters/htmlExporter'
export { JsonImportPlugin } from './importers/jsonImporter'

// Export example plugins (not registered by default)
export { MermaidExportPlugin } from './examples/mermaidExporter'

// Setup default plugins
import { pluginRegistry } from './registry'
import { JsonExportPlugin } from './exporters/jsonExporter'
import { SnapshotExportPlugin } from './exporters/snapshotExporter'
import { HtmlExportPlugin } from './exporters/htmlExporter'
import { JsonImportPlugin } from './importers/jsonImporter'

/**
 * Register all built-in plugins
 */
export function registerBuiltinPlugins(): void {
  // Export plugins
  pluginRegistry.registerExportPlugin(new JsonExportPlugin())
  pluginRegistry.registerExportPlugin(new SnapshotExportPlugin())
  pluginRegistry.registerExportPlugin(new HtmlExportPlugin())

  // Import plugins
  pluginRegistry.registerImportPlugin(new JsonImportPlugin())
}

/**
 * Register example plugins for demo/GitHub Pages builds
 * Controlled by VITE_ENABLE_DEMO_PLUGINS environment variable
 */
export async function registerDemoPlugins(): Promise<void> {
  // Only load example plugins if explicitly enabled or in DEV mode
  if (import.meta.env.VITE_ENABLE_DEMO_PLUGINS === 'true' || import.meta.env.DEV) {
    try {
      const { MermaidExportPlugin } = await import('./examples/mermaidExporter');
      pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
      console.info('Demo plugins enabled: Mermaid export plugin registered')
    } catch (e) {
      console.error('Failed to load demo plugins', e)
    }
  }
}

// Auto-register built-in plugins when module is imported
registerBuiltinPlugins()

// Auto-register demo plugins moved to App initialization to ensure UI sync
