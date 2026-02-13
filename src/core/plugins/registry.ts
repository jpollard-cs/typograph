import type {
  IExportPlugin,
  IImportPlugin,
  INodeActionPlugin,
  ICodeGeneratorPlugin,
  ICodeBlockFormatterPlugin,
  IThemePlugin,
} from './types'

/**
 * Central registry for all plugins
 */
export class PluginRegistry {
  private exportPlugins: Map<string, IExportPlugin> = new Map()
  private importPlugins: Map<string, IImportPlugin> = new Map()
  private nodeActionPlugins: Map<string, INodeActionPlugin> = new Map()
  private codeGeneratorPlugins: Map<string, ICodeGeneratorPlugin> = new Map()
  private codeBlockFormatterPlugins: Map<string, ICodeBlockFormatterPlugin> = new Map()
  private themePlugins: Map<string, IThemePlugin> = new Map()

  /**
   * Register an export plugin
   */
  registerExportPlugin(plugin: IExportPlugin): void {
    if (this.exportPlugins.has(plugin.format)) {
      console.warn(`Export plugin for format '${plugin.format}' already registered. Overwriting.`)
    }
    this.exportPlugins.set(plugin.format, plugin)
  }

  /**
   * Register an import plugin
   */
  registerImportPlugin(plugin: IImportPlugin): void {
    if (this.importPlugins.has(plugin.format)) {
      console.warn(`Import plugin for format '${plugin.format}' already registered. Overwriting.`)
    }
    this.importPlugins.set(plugin.format, plugin)
  }

  /**
   * Register a node action plugin
   */
  registerNodeActionPlugin(plugin: INodeActionPlugin): void {
    if (this.nodeActionPlugins.has(plugin.id)) {
      console.warn(`Node action plugin '${plugin.id}' already registered. Overwriting.`)
    }
    this.nodeActionPlugins.set(plugin.id, plugin)
  }

  /**
   * Register a code generator plugin
   */
  registerCodeGeneratorPlugin(plugin: ICodeGeneratorPlugin): void {
    if (this.codeGeneratorPlugins.has(plugin.id)) {
      console.warn(`Code generator plugin '${plugin.id}' already registered. Overwriting.`)
    }
    this.codeGeneratorPlugins.set(plugin.id, plugin)
  }

  /**
   * Register a code block formatter plugin
   */
  registerCodeBlockFormatterPlugin(plugin: ICodeBlockFormatterPlugin): void {
    if (this.codeBlockFormatterPlugins.has(plugin.id)) {
      console.warn(`Code block formatter plugin '${plugin.id}' already registered. Overwriting.`)
    }
    this.codeBlockFormatterPlugins.set(plugin.id, plugin)
  }

  /**
   * Register a theme plugin
   */
  registerThemePlugin(plugin: IThemePlugin): void {
    if (this.themePlugins.has(plugin.id)) {
      console.warn(`Theme plugin '${plugin.id}' already registered. Overwriting.`)
    }
    this.themePlugins.set(plugin.id, plugin)
  }

  /**
   * Get an export plugin by format
   */
  getExportPlugin(format: string): IExportPlugin | undefined {
    return this.exportPlugins.get(format)
  }

  /**
   * Get an import plugin by format
   */
  getImportPlugin(format: string): IImportPlugin | undefined {
    return this.importPlugins.get(format)
  }

  /**
   * Get a node action plugin by id
   */
  getNodeActionPlugin(id: string): INodeActionPlugin | undefined {
    return this.nodeActionPlugins.get(id)
  }

  /**
   * Get a code generator plugin by id
   */
  getCodeGeneratorPlugin(id: string): ICodeGeneratorPlugin | undefined {
    return this.codeGeneratorPlugins.get(id)
  }

  /**
   * Find a code block formatter plugin by markdown language id
   */
  findCodeBlockFormatterPlugin(language: string): ICodeBlockFormatterPlugin | undefined {
    const normalizedLanguage = language.trim().toLowerCase()
    if (!normalizedLanguage) return undefined

    return Array.from(this.codeBlockFormatterPlugins.values()).find((plugin) => {
      if (typeof plugin.canFormat === 'function') {
        return plugin.canFormat(normalizedLanguage)
      }
      return plugin.languages.some(
        (supported) => supported.trim().toLowerCase() === normalizedLanguage
      )
    })
  }

  /**
   * Get a theme plugin by id
   */
  getThemePlugin(id: string): IThemePlugin | undefined {
    return this.themePlugins.get(id)
  }

  /**
   * Get all registered export plugins
   */
  getAllExportPlugins(): IExportPlugin[] {
    return Array.from(this.exportPlugins.values())
  }

  /**
   * Get all registered import plugins
   */
  getAllImportPlugins(): IImportPlugin[] {
    return Array.from(this.importPlugins.values())
  }

  /**
   * Get all registered node action plugins
   */
  getAllNodeActionPlugins(): INodeActionPlugin[] {
    return Array.from(this.nodeActionPlugins.values())
  }

  /**
   * Get all registered code generator plugins
   */
  getAllCodeGeneratorPlugins(): ICodeGeneratorPlugin[] {
    return Array.from(this.codeGeneratorPlugins.values())
  }

  /**
   * Get all registered code block formatter plugins
   */
  getAllCodeBlockFormatterPlugins(): ICodeBlockFormatterPlugin[] {
    return Array.from(this.codeBlockFormatterPlugins.values())
  }

  /**
   * Get all registered theme plugins
   */
  getAllThemePlugins(): IThemePlugin[] {
    return Array.from(this.themePlugins.values())
  }

  /**
   * Find an import plugin that can handle a file with the given extension
   */
  findImportPluginByExtension(extension: string): IImportPlugin | undefined {
    const normalized = extension.toLowerCase()
    return Array.from(this.importPlugins.values()).find((plugin) =>
      plugin.extensions.some((ext) => ext.toLowerCase() === normalized)
    )
  }
}

/**
 * Global plugin registry instance
 */
export const pluginRegistry = new PluginRegistry()
