import { JsonExportPlugin } from '../../core/plugins/exporters/jsonExporter'
import { PrettierCodeBlockFormatterPlugin } from '../../core/plugins/formatters/prettierCodeFormatter'
import { JsonImportPlugin } from '../../core/plugins/importers/jsonImporter'
import { pluginRegistry } from '../../core/plugins/registry'
import { BUILTIN_THEME_PLUGINS } from '../../core/plugins/themes/builtinThemes'

export function registerCliRuntimePlugins(): void {
  pluginRegistry.registerExportPlugin(new JsonExportPlugin())
  pluginRegistry.registerImportPlugin(new JsonImportPlugin())
  pluginRegistry.registerCodeBlockFormatterPlugin(new PrettierCodeBlockFormatterPlugin())
  BUILTIN_THEME_PLUGINS.forEach((plugin) => pluginRegistry.registerThemePlugin(plugin))
}
