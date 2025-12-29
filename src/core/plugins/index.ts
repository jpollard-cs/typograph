// Export types
export * from './types'
export * from './registry'

// Export built-in plugins
export { JsonExportPlugin } from './exporters/jsonExporter'
export { SnapshotExportPlugin } from './exporters/snapshotExporter'
export { HtmlExportPlugin } from './exporters/htmlExporter'
export { MermaidExportPlugin } from './exporters/mermaidExporter'
export { JsonImportPlugin } from './importers/jsonImporter'

// Setup default plugins
import { pluginRegistry } from './registry'
import { JsonExportPlugin } from './exporters/jsonExporter'
import { SnapshotExportPlugin } from './exporters/snapshotExporter'
import { HtmlExportPlugin } from './exporters/htmlExporter'
import { MermaidExportPlugin } from './exporters/mermaidExporter'
import { JsonImportPlugin } from './importers/jsonImporter'

/**
 * Register all built-in plugins
 */
export function registerBuiltinPlugins(): void {
  // Export plugins
  pluginRegistry.registerExportPlugin(new JsonExportPlugin())
  pluginRegistry.registerExportPlugin(new SnapshotExportPlugin())
  pluginRegistry.registerExportPlugin(new HtmlExportPlugin())
  pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
  
  // Import plugins
  pluginRegistry.registerImportPlugin(new JsonImportPlugin())
}

// Auto-register built-in plugins when module is imported
registerBuiltinPlugins()
