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

  async import(content: string): Promise<TGraphDoc> {
    try {
      const raw = JSON.parse(content)
      return migrateToDoc(raw)
    } catch (e) {
      throw new Error(`Failed to import JSON: ${(e as Error).message}`)
    }
  }
}
