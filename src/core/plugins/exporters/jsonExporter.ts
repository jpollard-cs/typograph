import type { TTypographConfig } from '../../config'
import type { TGraphDoc } from '../../graphSchema'
import type { IExportPlugin } from '../types'

/**
 * Export plugin for JSON format (complete document with events)
 */
export class JsonExportPlugin implements IExportPlugin {
  format = 'json'
  description = 'Complete diagram with event history'
  menuLabel = 'Export JSON'
  extension = '.json'

  export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    return Promise.resolve(JSON.stringify(doc, null, 2))
  }
}
