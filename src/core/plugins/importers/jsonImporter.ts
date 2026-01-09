import { migrateToDoc } from '../../migrations'

import type { TGraphDoc } from '../../graphSchema'
import type { IImportPlugin } from '../types'

/**
 * Import plugin for JSON format
 */
export class JsonImportPlugin implements IImportPlugin {
  format = 'json'
  description = 'Import diagram from JSON format'
  menuLabel = 'Import JSON...'
  extensions = ['.json']

  import(content: string): Promise<TGraphDoc> {
    try {
      const raw: unknown = JSON.parse(content)
      return Promise.resolve(migrateToDoc(raw))
    } catch (e) {
      return Promise.reject(new Error(`Failed to import JSON: ${(e as Error).message}`))
    }
  }
}
