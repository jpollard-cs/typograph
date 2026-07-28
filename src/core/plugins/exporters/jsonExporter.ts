import { exportGraphDocAsTypographDocument } from '../../document'

import type { TTypographConfig } from '../../config'
import type { TGraphDoc } from '../../graphSchema'
import type { IExportPlugin } from '../types'

/** Package version used for `createdWith` on exported documents. */
const CREATED_WITH = '0.1.0'

/**
 * Export plugin for canonical Typograph documents
 */
export class JsonExportPlugin implements IExportPlugin {
  format = 'json'
  description = 'Canonical Typograph document (.typograph.json)'
  menuLabel = 'Export Typograph Document'
  extension = '.typograph.json'

  export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    return Promise.resolve(exportGraphDocAsTypographDocument(doc, { createdWith: CREATED_WITH }))
  }
}
