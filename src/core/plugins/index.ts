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
export function registerDemoPlugins(): void {
  // Only load example plugins if explicitly enabled (e.g., for GitHub Pages demo)
  if (import.meta.env.VITE_ENABLE_DEMO_PLUGINS === 'true') {
    // Lazy load to avoid bundling in production builds
    import('./examples/mermaidExporter').then(({ MermaidExportPlugin }) => {
      pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
      console.info('Demo plugins enabled: Mermaid export plugin registered')
    })
  }
}

// Auto-register built-in plugins when module is imported
registerBuiltinPlugins()

// Auto-register demo plugins if enabled
registerDemoPlugins()
