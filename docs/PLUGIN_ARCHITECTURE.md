# Plugin Architecture Guide

## Overview

The Typograph plugin architecture provides a modular and extensible way to add custom export/import formats, node actions, and code generators.

## Core Interfaces

### IExportPlugin

Export plugins convert diagrams to different formats.

```typescript
interface IExportPlugin {
  format: string              // Format identifier (e.g., 'json', 'html')
  description: string         // Human-readable description
  extension: string           // File extension (e.g., '.json', '.html')
  export(doc: TGraphDoc, config: TTypographConfig): Promise<string>
}
```

### IImportPlugin

Import plugins parse external formats into Typograph documents.

```typescript
interface IImportPlugin {
  format: string              // Format identifier
  description: string         // Human-readable description
  extensions: string[]        // Supported file extensions
  import(content: string): Promise<TGraphDoc>
}
```

### Future Extensions

- `INodeActionPlugin` - Custom node actions
- `ICodeGeneratorPlugin` - Code generation from diagrams

## Built-in Plugins

### Export Plugins

1. **JsonExportPlugin** (`json`)
   - Exports complete document with event history
   - Extension: `.json`

2. **SnapshotExportPlugin** (`snapshot`)
   - Exports current state without events
   - Extension: `.snapshot.json`

3. **HtmlExportPlugin** (`html`)
   - Exports standalone HTML document
   - Extension: `.html`

### Import Plugins

1. **JsonImportPlugin** (`json`)
   - Imports JSON format with automatic migration
   - Supports legacy formats

## Using the Plugin System

### In the UI (App.tsx)

```typescript
import { pluginRegistry } from '../core/plugins'

// Export with a specific plugin
const exportDiagram = async (format: string) => {
  const plugin = pluginRegistry.getExportPlugin(format)
  if (!plugin) {
    alert('Export format not found')
    return
  }
  const exported = await plugin.export(doc, config)
  download(`diagram${plugin.extension}`, exported)
}

// Import with a specific plugin
const importDiagram = async (file: File) => {
  const reader = new FileReader()
  reader.onload = async () => {
    const content = String(reader.result)
    const plugin = pluginRegistry.getImportPlugin('json')
    if (!plugin) {
      alert('Import plugin not found')
      return
    }
    const doc = await plugin.import(content)
    setDoc(doc)
  }
  reader.readAsText(file)
}
```

### In the CLI

```bash
# Export to different formats
npx tsx src/cli/cli.ts export diagram.json -f json -o output.json
npx tsx src/cli/cli.ts export diagram.json -f html -o output.html
npx tsx src/cli/cli.ts export diagram.json -f snapshot -o snapshot.json

# List available formats (shown on error)
npx tsx src/cli/cli.ts export diagram.json -f invalid
# Output: Available formats: json, snapshot, html
```

## Creating Custom Plugins

### Custom Export Plugin Example

```typescript
import type { IExportPlugin } from '../core/plugins/types'
import type { TGraphDoc } from '../core/graphSchema'
import type { TTypographConfig } from '../core/config'

export class MermaidExportPlugin implements IExportPlugin {
  format = 'mermaid'
  description = 'Export to Mermaid diagram format'
  extension = '.mmd'

  async export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    const nodes = doc.snapshot.nodes
    const edges = doc.snapshot.edges
    
    let mermaid = 'graph LR\n'
    
    // Add nodes
    nodes.forEach(node => {
      mermaid += `  ${node.id}[${node.label}]\n`
    })
    
    // Add edges
    edges.forEach(edge => {
      const label = edge.label ? `|${edge.label}|` : ''
      mermaid += `  ${edge.source} -->${label} ${edge.target}\n`
    })
    
    return mermaid
  }
}

// Register the plugin
import { pluginRegistry } from '../core/plugins'
pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
```

### Custom Import Plugin Example

```typescript
import type { IImportPlugin } from '../core/plugins/types'
import type { TGraphDoc } from '../core/graphSchema'

export class CsvImportPlugin implements IImportPlugin {
  format = 'csv'
  description = 'Import nodes from CSV'
  extensions = ['.csv']

  async import(content: string): Promise<TGraphDoc> {
    const lines = content.split('\n')
    const nodes = []
    
    // Parse CSV (simplified)
    for (let i = 1; i < lines.length; i++) {
      const [id, type, label] = lines[i].split(',')
      if (id && type && label) {
        nodes.push({
          id,
          type,
          label,
          position: { x: i * 100, y: 0 },
          data: {}
        })
      }
    }
    
    return {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Imported from CSV',
      theme: 'light',
      snapshot: { nodes, edges: [] },
      events: []
    }
  }
}

// Register the plugin
import { pluginRegistry } from '../core/plugins'
pluginRegistry.registerImportPlugin(new CsvImportPlugin())
```

## Plugin Registry API

### Registering Plugins

```typescript
import { pluginRegistry } from '../core/plugins'

// Register export plugin
pluginRegistry.registerExportPlugin(new MyExportPlugin())

// Register import plugin
pluginRegistry.registerImportPlugin(new MyImportPlugin())
```

### Retrieving Plugins

```typescript
// Get by format
const jsonExporter = pluginRegistry.getExportPlugin('json')
const jsonImporter = pluginRegistry.getImportPlugin('json')

// Get all plugins
const allExporters = pluginRegistry.getAllExportPlugins()
const allImporters = pluginRegistry.getAllImportPlugins()

// Find importer by extension
const plugin = pluginRegistry.findImportPluginByExtension('.json')
```

## Security Considerations

### XSS Prevention

All HTML exports properly escape user content to prevent XSS attacks:

```typescript
const escapeHtml = (str: string) => str
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;')
```

### Type Safety

- Avoid type assertions (`as any`)
- Use proper type guards for optional properties
- Validate input data before processing

## Testing

See `src/core/plugins/__tests__/` for comprehensive test examples:

- `registry.test.ts` - Plugin registry tests
- `exportPlugins.test.ts` - Export plugin tests
- `importPlugins.test.ts` - Import plugin tests

## Future Enhancements

1. **Node Action Plugins** - Custom actions on nodes
2. **Code Generator Plugins** - Generate code from diagrams
3. **Validation Plugins** - Validate diagram structure
4. **Transform Plugins** - Transform diagrams programmatically
5. **Remote Plugins** - Load plugins from URLs or NPM packages
