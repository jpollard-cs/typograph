import { pluginRegistry } from './plugins'

import type { TTypographConfig } from './config'
import type { TGraphDoc } from './graphSchema'

/**
 * @deprecated Use pluginRegistry.getExportPlugin('html') instead
 * Kept for backward compatibility
 */
export async function exportHTML(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  const htmlPlugin = pluginRegistry.getExportPlugin('html')
  if (!htmlPlugin) {
    throw new Error('HTML export plugin not found')
  }
  return htmlPlugin.export(doc, config)
}
