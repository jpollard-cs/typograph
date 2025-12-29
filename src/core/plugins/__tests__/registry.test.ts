import { describe, it, expect, beforeEach } from 'vitest'
import { PluginRegistry } from '../registry'
import type { IExportPlugin, IImportPlugin } from '../types'
import type { TGraphDoc } from '../../graphSchema'
import type { TTypographConfig } from '../../config'

// Mock plugins for testing
class MockExportPlugin implements IExportPlugin {
  format = 'mock'
  description = 'Mock export plugin'
  menuLabel = 'Export Mock'
  extension = '.mock'
  
  async export(_doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    return 'mock export'
  }
}

class MockImportPlugin implements IImportPlugin {
  format = 'mock'
  description = 'Mock import plugin'
  menuLabel = 'Import Mock'
  extensions = ['.mock', '.test']
  
  async import(_content: string): Promise<TGraphDoc> {
    return {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Mock Document',
      theme: 'light',
      snapshot: { nodes: [], edges: [] },
      events: []
    }
  }
}

describe('PluginRegistry', () => {
  let registry: PluginRegistry

  beforeEach(() => {
    registry = new PluginRegistry()
  })

  describe('Export Plugins', () => {
    it('should register an export plugin', () => {
      const plugin = new MockExportPlugin()
      registry.registerExportPlugin(plugin)
      
      const retrieved = registry.getExportPlugin('mock')
      expect(retrieved).toBe(plugin)
    })

    it('should retrieve all export plugins', () => {
      const plugin1 = new MockExportPlugin()
      const plugin2 = new MockExportPlugin()
      plugin2.format = 'mock2'
      
      registry.registerExportPlugin(plugin1)
      registry.registerExportPlugin(plugin2)
      
      const all = registry.getAllExportPlugins()
      expect(all).toHaveLength(2)
      expect(all).toContain(plugin1)
      expect(all).toContain(plugin2)
    })

    it('should return undefined for unregistered format', () => {
      const retrieved = registry.getExportPlugin('nonexistent')
      expect(retrieved).toBeUndefined()
    })
  })

  describe('Import Plugins', () => {
    it('should register an import plugin', () => {
      const plugin = new MockImportPlugin()
      registry.registerImportPlugin(plugin)
      
      const retrieved = registry.getImportPlugin('mock')
      expect(retrieved).toBe(plugin)
    })

    it('should retrieve all import plugins', () => {
      const plugin1 = new MockImportPlugin()
      const plugin2 = new MockImportPlugin()
      plugin2.format = 'mock2'
      
      registry.registerImportPlugin(plugin1)
      registry.registerImportPlugin(plugin2)
      
      const all = registry.getAllImportPlugins()
      expect(all).toHaveLength(2)
    })

    it('should find plugin by extension', () => {
      const plugin = new MockImportPlugin()
      registry.registerImportPlugin(plugin)
      
      const foundByFirst = registry.findImportPluginByExtension('.mock')
      expect(foundByFirst).toBe(plugin)
      
      const foundBySecond = registry.findImportPluginByExtension('.test')
      expect(foundBySecond).toBe(plugin)
    })

    it('should handle case-insensitive extension matching', () => {
      const plugin = new MockImportPlugin()
      registry.registerImportPlugin(plugin)
      
      const found = registry.findImportPluginByExtension('.MOCK')
      expect(found).toBe(plugin)
    })

    it('should return undefined for unrecognized extension', () => {
      const plugin = new MockImportPlugin()
      registry.registerImportPlugin(plugin)
      
      const found = registry.findImportPluginByExtension('.unknown')
      expect(found).toBeUndefined()
    })
  })
})
