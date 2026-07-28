import { loadGraphDocFromJson } from '../../document'

import type { TGraphDoc } from '../../graphSchema'
import type { IImportPlugin } from '../types'

/**
 * Import plugin for Typograph documents (canonical and legacy JSON shapes)
 */
export class JsonImportPlugin implements IImportPlugin {
  format = 'json'
  description =
    'Open a Typograph document (.typograph.json) with optional sibling type packs (.typograph-types.json)'
  menuLabel = 'Open Typograph Document...'
  extensions = ['.typograph.json', '.json', '.typograph-types.json']

  import(content: string): Promise<TGraphDoc> {
    try {
      const raw: unknown = JSON.parse(content)
      return Promise.resolve(loadGraphDocFromJson(raw))
    } catch (e) {
      return Promise.reject(new Error(`Failed to import JSON: ${(e as Error).message}`))
    }
  }
}
