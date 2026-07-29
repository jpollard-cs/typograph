import { describe, it, expect, vi } from 'vitest'

import { EventFactory } from '../../../domain/events/EventFactory'
import { YjsGraphRepository } from '../YjsGraphRepository'

// Mock IndexedDB persistence to avoid actual DB operations in tests
vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: vi.fn().mockImplementation(() => ({
    whenSynced: Promise.resolve(),
    destroy: vi.fn().mockResolvedValue(undefined),
  })),
}))

describe('YjsGraphRepository semantic ledger', () => {
  it('exports semantic ledger metadata and events', async () => {
    const repo = new YjsGraphRepository(false)
    await repo.initialize(`ledger-export-${Date.now()}`)

    const typeDependencies = [
      {
        id: '@acme/platform',
        version: '1.0.0',
        integrity: `sha256-${'A'.repeat(43)}=`,
      },
    ]
    repo.updateMetadata({ title: 'Ledger Export', theme: 'dark', typeDependencies })
    repo.saveEvent(EventFactory.nodeRemoved('node-1'))
    repo.saveEvent(EventFactory.edgeRemoved('edge-1'))

    const ledger = repo.exportSemanticLedgerJSON()

    expect(ledger.metadata.title).toBe('Ledger Export')
    expect(ledger.metadata.theme).toBe('dark')
    expect(ledger.metadata.typeDependencies).toEqual(typeDependencies)
    expect(ledger.events).toHaveLength(2)
    expect(ledger.events[0].type).toBe('NodeRemoved')
    expect(ledger.events[1].type).toBe('EdgeRemoved')

    repo.dispose()
  })

  it('imports semantic ledger and replaces existing events', async () => {
    const sourceRepo = new YjsGraphRepository(false)
    await sourceRepo.initialize(`ledger-source-${Date.now()}`)
    const typeDependencies = [
      {
        id: '@acme/platform',
        version: '1.0.0',
        integrity: `sha256-${'A'.repeat(43)}=`,
      },
    ]
    sourceRepo.updateMetadata({
      title: 'Imported Ledger',
      theme: 'tron',
      typeDependencies,
    })
    sourceRepo.saveEvent(EventFactory.nodeRemoved('node-a'))
    sourceRepo.saveEvent(EventFactory.edgeRemoved('edge-a'))

    const exportedLedger = sourceRepo.exportSemanticLedgerJSON()

    const targetRepo = new YjsGraphRepository(false)
    await targetRepo.initialize(`ledger-target-${Date.now()}`)
    targetRepo.updateMetadata({ title: 'Old Title', theme: 'light' })
    targetRepo.saveEvent(EventFactory.nodeRemoved('stale-node'))

    targetRepo.importSemanticLedgerJSON(exportedLedger)

    const importedLedger = targetRepo.exportSemanticLedgerJSON()
    expect(importedLedger.metadata.title).toBe('Imported Ledger')
    expect(importedLedger.metadata.theme).toBe('tron')
    expect(importedLedger.metadata.typeDependencies).toEqual(typeDependencies)
    expect(importedLedger.events).toHaveLength(2)
    expect(importedLedger.events[0].type).toBe('NodeRemoved')
    expect(importedLedger.events[1].type).toBe('EdgeRemoved')

    sourceRepo.dispose()
    targetRepo.dispose()
  })
})
