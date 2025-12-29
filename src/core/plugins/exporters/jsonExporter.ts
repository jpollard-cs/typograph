import type { IExportPlugin } from '../types'
import type { TGraphDoc } from '../../graphSchema'
import type { TTypographConfig } from '../../config'

/**
 * Export plugin for JSON format (complete document with events)
 */
export class JsonExportPlugin implements IExportPlugin {
  format = 'json'
  description = 'Complete diagram with event history'
  menuLabel = 'Export JSON'
  extension = '.json'

  async export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    return JSON.stringify(doc, null, 2)
  }
}
