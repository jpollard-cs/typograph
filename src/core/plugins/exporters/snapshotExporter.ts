import { replay } from '../../history'

import type { TTypographConfig } from '../../config'
import type { TGraphDoc } from '../../graphSchema'
import type { IExportPlugin } from '../types'

/**
 * Export plugin for snapshot format (current state without event history)
 */
export class SnapshotExportPlugin implements IExportPlugin {
  format = 'snapshot'
  description = 'Current diagram state without event history'
  menuLabel = 'Export Snapshot (HTML)'
  extension = '.snapshot.json'

  export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    // Get the current state by replaying all events
    const events = doc.events || []
    const current = replay(doc, events.length)

    // Create a new document with the current state as snapshot and no events
    const snapshotDoc: TGraphDoc = {
      ...doc,
      snapshot: current,
      events: [],
    }

    return Promise.resolve(JSON.stringify(snapshotDoc, null, 2))
  }
}
