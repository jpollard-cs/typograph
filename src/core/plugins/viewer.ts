import { JsonExportPlugin } from './exporters/jsonExporter'
import { SnapshotExportPlugin } from './exporters/snapshotExporter'
import { JsonImportPlugin } from './importers/jsonImporter'
import { pluginRegistry } from './registry'
import { BUILTIN_THEME_PLUGINS } from './themes/builtinThemes'

/**
 * Register plugins for the standalone viewer
 * EXCLUDES HtmlExportPlugin to prevent circular dependency
 */
export function registerViewerPlugins(): void {
  // Export plugins (excluding HTML export)
  pluginRegistry.registerExportPlugin(new JsonExportPlugin())
  pluginRegistry.registerExportPlugin(new SnapshotExportPlugin())

  // Import plugins
  pluginRegistry.registerImportPlugin(new JsonImportPlugin())

  // Theme plugins
  BUILTIN_THEME_PLUGINS.forEach((plugin) => {
    pluginRegistry.registerThemePlugin(plugin)
  })
}
