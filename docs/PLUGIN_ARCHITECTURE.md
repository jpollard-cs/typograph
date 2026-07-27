# Plugin Architecture Guide

> **Current status:** This document describes Typograph's internal plugin
> registry and built-in extension points. It is not yet a stable third-party
> plugin SDK, and code importing these application internals remains part of the
> AGPL-covered core. The public plugin protocol will be extracted into a
> separately versioned Apache-2.0 package before proprietary plugins are
> supported. See
> `docs/adr/0002-licensing-extension-and-portability-boundaries.md`.

## Table of Contents

1. [Overview](#overview)
2. [Quick Start](#quick-start)
3. [Core Interfaces](#core-interfaces)
4. [Built-in Plugins](#built-in-plugins)
5. [Using the Plugin System](#using-the-plugin-system)
6. [Creating Custom Plugins](#creating-custom-plugins)
   - [Step-by-Step: Creating an Export Plugin](#step-by-step-creating-an-export-plugin)
   - [Step-by-Step: Creating an Import Plugin](#step-by-step-creating-an-import-plugin)
   - [Advanced: Complex Export Plugin](#advanced-complex-export-plugin-with-configuration)
7. [Plugin Registry API](#plugin-registry-api)
8. [Testing](#testing)
9. [Best Practices](#best-practices)
10. [Troubleshooting](#troubleshooting)
11. [CLI Integration](#cli-integration)
12. [Real-World Examples](#real-world-examples)
13. [Security Considerations](#security-considerations)
14. [Future Enhancements](#future-enhancements)

## Overview

The Typograph plugin architecture provides a modular and extensible way to add custom export/import formats, node actions, and code generators. This guide will walk you through everything you need to know to create your own plugins.

## Quick Start

Want to create a plugin quickly? Here's the minimal code:

### Minimal Export Plugin

```typescript
// src/core/plugins/exporters/myExporter.ts
import type { IExportPlugin } from '../types'
import type { TGraphDoc, TTypographConfig } from '../../graphSchema'

export class MyExportPlugin implements IExportPlugin {
  format = 'myformat'
  description = 'My custom format'
  extension = '.myext'

  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    // Convert doc to your format
    return JSON.stringify(doc.snapshot, null, 2)
  }
}

// Register it
import { pluginRegistry } from '../registry'
pluginRegistry.registerExportPlugin(new MyExportPlugin())
```

### Minimal Import Plugin

```typescript
// src/core/plugins/importers/myImporter.ts
import type { IImportPlugin } from '../types'
import type { TGraphDoc } from '../../graphSchema'

export class MyImportPlugin implements IImportPlugin {
  format = 'myformat'
  description = 'Import my custom format'
  extensions = ['.myext']

  async import(content: string): Promise<TGraphDoc> {
    const data = JSON.parse(content)

    return {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Imported Document',
      theme: 'light',
      snapshot: data,
      events: [],
    }
  }
}

// Register it
import { pluginRegistry } from '../registry'
pluginRegistry.registerImportPlugin(new MyImportPlugin())
```

### Use It

```typescript
// Export
const plugin = pluginRegistry.getExportPlugin('myformat')
const output = await plugin.export(doc, config)

// Import
const importer = pluginRegistry.getImportPlugin('myformat')
const doc = await importer.import(fileContent)
```

or via CLI:

```bash
npx tsx src/cli/cli.ts export diagram.json -f myformat -o output.myext
```

## Core Interfaces

### IExportPlugin

Export plugins convert diagrams to different formats.

```typescript
interface IExportPlugin {
  format: string // Format identifier (e.g., 'json', 'html')
  description: string // Human-readable description
  menuLabel: string // Menu display text (e.g., 'Export JSON', 'Export as Mermaid')
  extension: string // File extension (e.g., '.json', '.html')
  export(doc: TGraphDoc, config: TTypographConfig): Promise<string>
}
```

**Note**: Custom plugins automatically appear in the File menu using the `menuLabel` field.

### IImportPlugin

Import plugins parse external formats into Typograph documents.

```typescript
interface IImportPlugin {
  format: string // Format identifier
  description: string // Human-readable description
  menuLabel: string // Menu display text (e.g., 'Import JSON', 'Import Mermaid')
  extensions: string[] // Supported file extensions
  import(content: string): Promise<TGraphDoc>
}
```

**Note**: Custom plugins automatically appear in the File menu using the `menuLabel` field.

### Future Extensions

- `INodeActionPlugin` - Custom node actions
- `ICodeGeneratorPlugin` - Code generation from diagrams
- `ICodeBlockFormatterPlugin` - Format fenced code blocks in the markdown preview
  (already implemented; see Markdown Preview Edits below)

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

## Example Plugins

The repository includes example plugins in `src/core/plugins/examples/` that demonstrate how to create custom plugins. These are **not registered by default** because Typograph's node types are flexible and domain-specific.

### Demo Mode (GitHub Pages)

For demo and GitHub Pages builds, example plugins can be automatically enabled using the `VITE_ENABLE_DEMO_PLUGINS` environment variable:

```bash
# Enable demo plugins for local development
VITE_ENABLE_DEMO_PLUGINS=true npm run dev

# Or build with demo plugins
VITE_ENABLE_DEMO_PLUGINS=true npm run build
```

When enabled, example plugins are automatically registered at startup and appear in the File menu.

### Mermaid Export Plugin (Example)

**Location**: `src/core/plugins/examples/mermaidExporter.ts`  
**Format**: `mermaid`  
**Extension**: `.mmd`

An example plugin that exports diagrams to Mermaid flowchart format. **Note**: This plugin uses hardcoded node type mappings that may not match your domain. Use it as a template and customize for your needs.

**Manual Registration:**

```typescript
import { pluginRegistry, MermaidExportPlugin } from './core/plugins'

// Register the example plugin
pluginRegistry.registerExportPlugin(new MermaidExportPlugin())

// Now available for export
const plugin = pluginRegistry.getExportPlugin('mermaid')
const output = await plugin.export(doc, config)
```

See `src/core/plugins/examples/README.md` for more details on using and customizing example plugins.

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

This section provides comprehensive guides for creating your own custom plugins.

### Automatic Menu Integration

**New in this version**: Custom plugins automatically appear in the File menu once registered! Simply set the `menuLabel` field in your plugin, and it will be displayed in the appropriate section:

- Export plugins appear in the export section with their `menuLabel`
- Import plugins appear in the import section with their `menuLabel`

No additional UI code needed - just register your plugin and it's ready to use.

### Understanding the Plugin Lifecycle

1. **Plugin Creation** - Implement the interface with required properties and methods (including `menuLabel`)
2. **Registration** - Register your plugin with the global registry
3. **Automatic Discovery** - Plugin automatically appears in File menu
4. **Execution** - The plugin is invoked when user selects it from the menu

### Step-by-Step: Creating an Export Plugin

#### Step 1: Set Up Your Plugin File

Create a new file in `src/core/plugins/exporters/` (or your custom location):

```typescript
// src/core/plugins/exporters/mermaidExporter.ts
import type { IExportPlugin } from '../types'
import type { TGraphDoc } from '../../graphSchema'
import type { TTypographConfig } from '../../config'
```

#### Step 2: Implement the Interface

```typescript
export class MermaidExportPlugin implements IExportPlugin {
  // Required: Unique format identifier (used for lookups)
  format = 'mermaid'

  // Required: Human-readable description
  description = 'Export to Mermaid diagram format'
  menuLabel = 'Export as Mermaid'

  // Required: File extension for exported files
  extension = '.mmd'

  // Required: Export method that converts TGraphDoc to your format
  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    // Your implementation here
    return ''
  }
}
```

#### Step 3: Implement Export Logic

Here's a complete implementation that exports to Mermaid format:

```typescript
export class MermaidExportPlugin implements IExportPlugin {
  format = 'mermaid'
  description = 'Export to Mermaid diagram format'
  menuLabel = 'Export as Mermaid'
  extension = '.mmd'

  async export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    // Access the current state of the diagram
    const nodes = doc.snapshot.nodes
    const edges = doc.snapshot.edges

    // Build the Mermaid diagram
    let mermaid = `graph LR\n`
    mermaid += `  %% ${doc.title}\n\n`

    // Export nodes with proper Mermaid syntax
    nodes.forEach((node) => {
      // Sanitize node labels for Mermaid
      const sanitizedLabel = node.label.replace(/"/g, '\\"')

      // Different shapes based on node type
      const shape = this.getNodeShape(node.type)
      mermaid += `  ${node.id}${shape.open}"${sanitizedLabel}"${shape.close}\n`
    })

    mermaid += '\n'

    // Export edges
    edges.forEach((edge) => {
      const label = edge.label ? `|${edge.label}|` : ''
      const style = edge.style?.dashed ? '-.->' : '-->'
      mermaid += `  ${edge.source} ${style}${label} ${edge.target}\n`
    })

    return mermaid
  }

  // Helper method to map node types to Mermaid shapes
  private getNodeShape(type: string): { open: string; close: string } {
    const shapes: Record<string, { open: string; close: string }> = {
      service: { open: '[', close: ']' }, // Rectangle
      database: { open: '[(', close: ')]' }, // Cylinder
      queue: { open: '([', close: '])' }, // Stadium
      domain: { open: '{{', close: '}}' }, // Hexagon
      tool: { open: '>', close: ']' }, // Asymmetric
    }
    return shapes[type] || { open: '[', close: ']' }
  }
}
```

#### Step 4: Register Your Plugin

Add to `src/core/plugins/index.ts`:

```typescript
export { MermaidExportPlugin } from './examples/mermaidExporter'

// In registerBuiltinPlugins() or create a custom registration function
export function registerCustomPlugins(): void {
  pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
}
```

Or register directly in your application:

```typescript
import { pluginRegistry } from './core/plugins'
import { MermaidExportPlugin } from './core/plugins/exporters/mermaidExporter'

pluginRegistry.registerExportPlugin(new MermaidExportPlugin())
```

### Step-by-Step: Creating an Import Plugin

#### Step 1: Set Up Your Plugin File

```typescript
// src/core/plugins/importers/csvImporter.ts
import type { IImportPlugin } from '../types'
import type { TGraphDoc } from '../../graphSchema'
import { cryptoRandomId } from '../../history'
```

#### Step 2: Implement the Interface

```typescript
export class CsvImportPlugin implements IImportPlugin {
  format = 'csv'
  description = 'Import nodes and edges from CSV format'
  extensions = ['.csv', '.txt'] // Can support multiple extensions

  async import(content: string): Promise<TGraphDoc> {
    // Implementation here
  }
}
```

#### Step 3: Implement Import Logic

Complete implementation with error handling:

```typescript
export class CsvImportPlugin implements IImportPlugin {
  format = 'csv'
  description = 'Import nodes and edges from CSV format'
  extensions = ['.csv', '.txt']

  async import(content: string): Promise<TGraphDoc> {
    const lines = content.trim().split('\n')

    if (lines.length === 0) {
      throw new Error('CSV file is empty')
    }

    // Parse header
    const header = lines[0]
      .toLowerCase()
      .split(',')
      .map((h) => h.trim())
    const expectedHeaders = ['id', 'type', 'label']

    if (!expectedHeaders.every((h) => header.includes(h))) {
      throw new Error(`CSV must have headers: ${expectedHeaders.join(', ')}`)
    }

    const nodes = []
    const errors: string[] = []

    // Parse data rows
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line) continue // Skip empty lines

      const values = this.parseCSVLine(line)

      try {
        const node = this.parseNode(header, values, i)
        nodes.push(node)
      } catch (e) {
        errors.push(`Line ${i + 1}: ${(e as Error).message}`)
      }
    }

    if (errors.length > 0 && nodes.length === 0) {
      throw new Error(`Import failed:\n${errors.join('\n')}`)
    }

    // Create the document
    return {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Imported from CSV',
      theme: 'light',
      snapshot: {
        nodes,
        edges: [], // Could be enhanced to import edges from a second CSV
      },
      events: [],
      configuration: {
        nodeTypes: this.extractNodeTypes(nodes),
      },
    }
  }

  // Helper: Parse a CSV line handling quoted values
  private parseCSVLine(line: string): string[] {
    const values: string[] = []
    let current = ''
    let inQuotes = false

    for (let i = 0; i < line.length; i++) {
      const char = line[i]

      if (char === '"') {
        inQuotes = !inQuotes
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim())
        current = ''
      } else {
        current += char
      }
    }
    values.push(current.trim())

    return values
  }

  // Helper: Parse a single node from CSV row
  private parseNode(header: string[], values: string[], lineNum: number): any {
    const data: Record<string, string> = {}
    header.forEach((key, idx) => {
      data[key] = values[idx] || ''
    })

    if (!data.id) {
      throw new Error('Missing required field: id')
    }
    if (!data.type) {
      throw new Error('Missing required field: type')
    }
    if (!data.label) {
      throw new Error('Missing required field: label')
    }

    return {
      id: data.id,
      type: data.type,
      label: data.label,
      position: {
        x: (lineNum - 1) * 200, // Spread nodes horizontally
        y: 0,
      },
      data: {
        description: data.description || '',
      },
    }
  }

  // Helper: Extract unique node types for configuration
  private extractNodeTypes(nodes: any[]): any[] {
    const typeMap = new Map<string, any>()

    nodes.forEach((node) => {
      if (!typeMap.has(node.type)) {
        typeMap.set(node.type, {
          type: node.type,
          label: node.type.charAt(0).toUpperCase() + node.type.slice(1),
          style: {},
        })
      }
    })

    return Array.from(typeMap.values())
  }
}
```

#### Step 4: Register and Test

```typescript
import { pluginRegistry } from './core/plugins'
import { CsvImportPlugin } from './core/plugins/importers/csvImporter'

// Register
pluginRegistry.registerImportPlugin(new CsvImportPlugin())

// Test
const csvContent = `id,type,label,description
svc1,service,API Gateway,Main entry point
svc2,service,Auth Service,Authentication
db1,database,User DB,User data storage`

const plugin = pluginRegistry.getImportPlugin('csv')
const doc = await plugin.import(csvContent)
```

### Advanced: Complex Export Plugin with Configuration

Here's an example of a more sophisticated plugin that uses configuration:

```typescript
export class PlantUMLExportPlugin implements IExportPlugin {
  format = 'plantuml'
  description = 'Export to PlantUML component diagram'
  extension = '.puml'

  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    let uml = '@startuml\n'
    uml += `title ${doc.title}\n\n`

    // Use config to determine styling
    const appearance = doc.configuration?.appearance
    if (appearance?.background === 'dark') {
      uml += 'skinparam backgroundColor #1e1e1e\n'
      uml += 'skinparam componentStyle rectangle\n\n'
    }

    // Group nodes by type
    const nodesByType = this.groupNodesByType(doc.snapshot.nodes)

    // Export each type as a package
    for (const [type, nodes] of nodesByType.entries()) {
      const typeConfig = config.nodeTypes.find((t) => t.type === type)
      uml += `package "${typeConfig?.label || type}" {\n`

      nodes.forEach((node) => {
        uml += `  [${node.label}] as ${node.id}\n`
        if ((node.data as any).description) {
          uml += `  note right of ${node.id}\n`
          uml += `    ${(node.data as any).description}\n`
          uml += `  end note\n`
        }
      })

      uml += '}\n\n'
    }

    // Export relationships
    doc.snapshot.edges.forEach((edge) => {
      const arrow = edge.style?.dashed ? '..' : '--'
      const label = edge.label ? ` : ${edge.label}` : ''
      uml += `${edge.source} ${arrow}> ${edge.target}${label}\n`
    })

    uml += '\n@enduml'
    return uml
  }

  private groupNodesByType(nodes: any[]): Map<string, any[]> {
    const groups = new Map<string, any[]>()
    nodes.forEach((node) => {
      const existing = groups.get(node.type) || []
      existing.push(node)
      groups.set(node.type, existing)
    })
    return groups
  }
}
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
const escapeHtml = (str: string) =>
  str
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

### Writing Tests for Your Custom Plugin

#### Testing an Export Plugin

```typescript
import { describe, it, expect } from 'vitest'
import { MermaidExportPlugin } from '../exporters/mermaidExporter'
import { DEFAULT_CONFIG } from '../../config'
import type { TGraphDoc } from '../../graphSchema'

describe('MermaidExportPlugin', () => {
  const mockDoc: TGraphDoc = {
    kind: 'orchestrator.graph',
    version: '1.0.0',
    title: 'Test Diagram',
    theme: 'light',
    snapshot: {
      nodes: [
        { id: 'n1', type: 'service', label: 'API Gateway', position: { x: 0, y: 0 }, data: {} },
        { id: 'n2', type: 'database', label: 'User DB', position: { x: 200, y: 0 }, data: {} },
      ],
      edges: [
        { id: 'e1', source: 'n1', target: 'n2', label: 'queries', style: { animated: true } },
      ],
    },
    events: [],
  }

  it('should export to Mermaid format', async () => {
    const plugin = new MermaidExportPlugin()
    const result = await plugin.export(mockDoc, DEFAULT_CONFIG)

    expect(result).toContain('graph LR')
    expect(result).toContain('n1["API Gateway"]')
    expect(result).toContain('n2')
    expect(result).toContain('n1 --> |queries| n2')
  })

  it('should handle nodes without edges', async () => {
    const docWithoutEdges = {
      ...mockDoc,
      snapshot: { ...mockDoc.snapshot, edges: [] },
    }

    const plugin = new MermaidExportPlugin()
    const result = await plugin.export(docWithoutEdges, DEFAULT_CONFIG)

    expect(result).toContain('n1')
    expect(result).toContain('n2')
    expect(result).not.toContain('-->')
  })

  it('should have correct metadata', () => {
    const plugin = new MermaidExportPlugin()
    expect(plugin.format).toBe('mermaid')
    expect(plugin.extension).toBe('.mmd')
    expect(plugin.description).toBeTruthy()
  })
})
```

#### Testing an Import Plugin

```typescript
import { describe, it, expect } from 'vitest'
import { CsvImportPlugin } from '../importers/csvImporter'

describe('CsvImportPlugin', () => {
  it('should import valid CSV', async () => {
    const plugin = new CsvImportPlugin()
    const csv = `id,type,label
svc1,service,API Gateway
db1,database,User DB`

    const doc = await plugin.import(csv)

    expect(doc.kind).toBe('orchestrator.graph')
    expect(doc.snapshot.nodes).toHaveLength(2)
    expect(doc.snapshot.nodes[0].id).toBe('svc1')
    expect(doc.snapshot.nodes[1].type).toBe('database')
  })

  it('should handle quoted values', async () => {
    const plugin = new CsvImportPlugin()
    const csv = `id,type,label,description
svc1,service,"API Gateway","Main entry point"
db1,database,"User DB","Stores user data"`

    const doc = await plugin.import(csv)
    expect(doc.snapshot.nodes[0].label).toBe('API Gateway')
    expect((doc.snapshot.nodes[0].data as any).description).toBe('Main entry point')
  })

  it('should throw error on invalid CSV', async () => {
    const plugin = new CsvImportPlugin()
    const invalidCsv = 'not,valid,headers\ndata,here,now'

    await expect(plugin.import(invalidCsv)).rejects.toThrow()
  })
})
```

## Best Practices

### 1. Error Handling

Always validate input and provide helpful error messages:

```typescript
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  // Validate input
  if (!doc.snapshot || !doc.snapshot.nodes) {
    throw new Error('Invalid document: missing snapshot or nodes')
  }

  if (doc.snapshot.nodes.length === 0) {
    throw new Error('Cannot export empty diagram')
  }

  try {
    // Your export logic
    return result
  } catch (e) {
    throw new Error(`Export failed: ${(e as Error).message}`)
  }
}
```

### 2. Type Safety

Leverage TypeScript's type system:

```typescript
import type { TGraphNode, TGraphEdge } from '../../graphSchema'

// Create helper functions with proper types
function formatNode(node: TGraphNode): string {
  // TypeScript will enforce that node has required properties
  return `${node.id}: ${node.label}`
}

function formatEdge(edge: TGraphEdge): string {
  return `${edge.source} -> ${edge.target}`
}
```

### 3. Configuration Usage

Respect user configuration:

```typescript
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  // Use document configuration
  const theme = doc.theme
  const layout = doc.configuration?.layout?.algorithm

  // Use global config for node types
  const nodeTypes = config.nodeTypes

  // Apply appropriate styling based on configuration
  const output = this.buildOutput(doc, { theme, layout, nodeTypes })
  return output
}
```

### 4. Performance Considerations

For large diagrams, consider performance:

```typescript
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  const nodes = doc.snapshot.nodes

  // Use array methods efficiently
  const lines = nodes.map(node => this.formatNode(node))

  // Join once instead of repeated concatenation
  return lines.join('\n')

  // Avoid this:
  // let result = ''
  // nodes.forEach(node => result += this.formatNode(node) + '\n')
}
```

### 5. Security

Always sanitize user input in exports:

```typescript
private sanitizeForFormat(text: string): string {
  // Remove or escape special characters for your format
  return text
    .replace(/[<>]/g, '') // Remove HTML tags
    .replace(/["']/g, '\\"') // Escape quotes
    .trim()
}

async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  const title = this.sanitizeForFormat(doc.title)
  const nodes = doc.snapshot.nodes.map(node => ({
    ...node,
    label: this.sanitizeForFormat(node.label)
  }))
  // ... rest of export
}
```

## Troubleshooting

### Plugin Not Found

**Problem:** `pluginRegistry.getExportPlugin('myformat')` returns `undefined`

**Solutions:**

1. Ensure plugin is registered before use
2. Check that the format name matches exactly (case-sensitive)
3. Verify registration code is being executed

```typescript
// Debug: List all registered plugins
console.log(
  'Registered export formats:',
  pluginRegistry.getAllExportPlugins().map((p) => p.format)
)
```

### Import Fails Silently

**Problem:** Import plugin doesn't throw errors but produces invalid documents

**Solutions:**

1. Add validation in your import method
2. Use Zod schema validation for the returned document
3. Log intermediate parsing steps

```typescript
import { GraphDoc } from '../../graphSchema'

async import(content: string): Promise<TGraphDoc> {
  const doc = this.parseContent(content)

  // Validate with Zod
  try {
    return GraphDoc.parse(doc)
  } catch (e) {
    console.error('Validation failed:', e)
    throw new Error('Generated document is invalid')
  }
}
```

### TypeScript Errors

**Problem:** TypeScript complains about missing properties

**Solutions:**

1. Ensure all interface properties are implemented
2. Check return types match `Promise<string>` for export or `Promise<TGraphDoc>` for import
3. Use `satisfies` keyword to catch errors early

```typescript
export class MyPlugin implements IExportPlugin {
  // Use 'satisfies' to ensure correct types
  format = 'myformat' satisfies string
  description = 'My custom format' satisfies string
  extension = '.myext' satisfies string

  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    return ''
  }
}
```

### Plugin Registration Timing

**Problem:** Plugin is undefined when used in UI, but works in tests

**Solutions:**

1. Register plugins in `src/core/plugins/index.ts` to auto-load
2. Ensure plugin module is imported before use
3. For dynamic plugins, use async registration

```typescript
// In your app initialization
import { registerCustomPlugins } from './core/plugins/custom'

async function initApp() {
  // Register custom plugins before app starts
  await registerCustomPlugins()

  // Now start your app
  startApp()
}
```

## CLI Integration

To make your plugin available in the CLI:

### 1. Update CLI Help Text

Edit `src/cli/cli.ts`:

```typescript
program
  .command('export <filename>')
  .description('Export a diagram to various formats')
  .option('-o, --output <output>', 'Output filename')
  .option(
    '-f, --format <format>',
    'Export format (json, html, snapshot, mermaid, plantuml)',
    'html'
  )
  .action(async (filename, options) => {
    // ... existing code
  })
```

### 2. Test CLI Export

```bash
# Export using your custom plugin
npx tsx src/cli/cli.ts export diagram.json -f mermaid -o output.mmd

# Verify output
cat output.mmd
```

### 3. Handle Plugin-Specific Options

For plugins that need custom options:

```typescript
program
  .command('export <filename>')
  .option('--mermaid-theme <theme>', 'Mermaid theme (dark, forest, neutral)')
  .action(async (filename, options) => {
    const plugin = pluginRegistry.getExportPlugin(options.format)

    // Pass custom options to plugin if supported
    if (plugin.format === 'mermaid' && options.mermaidTheme) {
      // Handle custom option
    }

    const output = await plugin.export(doc, config)
    // ...
  })
```

## Real-World Examples

### Example 1: GraphML Export

Full implementation of GraphML exporter:

```typescript
export class GraphMLExportPlugin implements IExportPlugin {
  format = 'graphml'
  description = 'Export to GraphML format for graph analysis tools'
  extension = '.graphml'

  async export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    xml += '<graphml xmlns="http://graphml.graphdrawing.org/xmlns">\n'
    xml += '  <graph id="G" edgedefault="directed">\n'

    // Define attributes
    xml += '    <key id="label" for="node" attr.name="label" attr.type="string"/>\n'
    xml += '    <key id="type" for="node" attr.name="type" attr.type="string"/>\n'

    // Export nodes
    doc.snapshot.nodes.forEach((node) => {
      xml += `    <node id="${this.escapeXml(node.id)}">\n`
      xml += `      <data key="label">${this.escapeXml(node.label)}</data>\n`
      xml += `      <data key="type">${this.escapeXml(node.type)}</data>\n`
      xml += '    </node>\n'
    })

    // Export edges
    doc.snapshot.edges.forEach((edge, idx) => {
      xml += `    <edge id="e${idx}" source="${this.escapeXml(edge.source)}" target="${this.escapeXml(edge.target)}"/>\n`
    })

    xml += '  </graph>\n'
    xml += '</graphml>'

    return xml
  }

  private escapeXml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  }
}
```

### Example 2: YAML Import

```typescript
export class YamlImportPlugin implements IImportPlugin {
  format = 'yaml'
  description = 'Import diagram from YAML format'
  extensions = ['.yaml', '.yml']

  async import(content: string): Promise<TGraphDoc> {
    // Note: You'd need to add 'js-yaml' package
    // npm install js-yaml @types/js-yaml
    const yaml = await import('js-yaml')

    const data = yaml.load(content) as any

    if (!data.nodes || !Array.isArray(data.nodes)) {
      throw new Error('YAML must contain a "nodes" array')
    }

    const nodes = data.nodes.map((n: any, idx: number) => ({
      id: n.id || `node_${idx}`,
      type: n.type || 'default',
      label: n.label || n.id || `Node ${idx}`,
      position: n.position || { x: idx * 200, y: 0 },
      data: {
        description: n.description || '',
        ...n.data,
      },
    }))

    const edges = (data.edges || []).map((e: any, idx: number) => ({
      id: e.id || `edge_${idx}`,
      source: e.source || e.from,
      target: e.target || e.to,
      label: e.label || '',
      style: e.style || { animated: true },
    }))

    return {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: data.title || 'Imported from YAML',
      theme: data.theme || 'light',
      snapshot: { nodes, edges },
      events: [],
    }
  }
}
```

## Plugin Development Checklist

Use this checklist when creating a new plugin:

### Export Plugin Checklist

- [ ] Created plugin file in `src/core/plugins/exporters/`
- [ ] Implemented `IExportPlugin` interface
- [ ] Set unique `format` identifier
- [ ] Set descriptive `description`
- [ ] Set appropriate file `extension`
- [ ] Implemented `export()` method
- [ ] Added input validation
- [ ] Added error handling with descriptive messages
- [ ] Sanitized user input to prevent injection attacks
- [ ] Tested with empty diagrams
- [ ] Tested with large diagrams (100+ nodes)
- [ ] Tested with special characters in labels
- [ ] Created unit tests
- [ ] Registered plugin in `index.ts` or app initialization
- [ ] Updated CLI help text if applicable
- [ ] Added example to documentation

### Import Plugin Checklist

- [ ] Created plugin file in `src/core/plugins/importers/`
- [ ] Implemented `IImportPlugin` interface
- [ ] Set unique `format` identifier
- [ ] Set descriptive `description`
- [ ] Set supported file `extensions`
- [ ] Implemented `import()` method
- [ ] Validated input format
- [ ] Added error handling with line numbers/context
- [ ] Handled edge cases (empty files, malformed data)
- [ ] Used Zod schema to validate output
- [ ] Tested with valid input
- [ ] Tested with invalid/malformed input
- [ ] Tested with edge cases
- [ ] Created unit tests
- [ ] Registered plugin in `index.ts` or app initialization
- [ ] Added example to documentation

## FAQ

### Q: Can I override a built-in plugin?

**A:** Yes, you can register a plugin with the same format name, and it will replace the existing one. The registry will log a warning:

```typescript
pluginRegistry.registerExportPlugin(new CustomJsonExportPlugin())
// Warning: Export plugin for format 'json' already registered. Overwriting.
```

### Q: How do I make my plugin available in the CLI?

**A:** Register it in `src/core/plugins/index.ts` in the `registerBuiltinPlugins()` function, or create your own registration function and call it in `src/cli/cli.ts`.

### Q: Can plugins have dependencies on external libraries?

**A:** Yes, but keep in mind:

- Add the dependency to `package.json`
- Consider the bundle size impact
- Use dynamic imports for large dependencies
- Document the requirement

```typescript
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  // Dynamic import to reduce bundle size
  const { default: someLibrary } = await import('some-library')
  return someLibrary.process(doc)
}
```

### Q: How do I access the full event history in an export plugin?

**A:** The `doc.events` array contains all events. You can replay them or export them directly:

```typescript
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  const events = doc.events || []

  // Include event history in export
  return JSON.stringify({
    snapshot: doc.snapshot,
    history: events.map(e => ({
      operation: e.op,
      timestamp: e.ts,
      actor: e.actor
    }))
  }, null, 2)
}
```

### Q: Can I create a plugin that exports to binary formats?

**A:** Currently, plugins return strings. For binary formats, you have two options:

1. Return a base64-encoded string
2. Return a data URL

```typescript
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  const binaryData = this.createBinaryData(doc)
  // Option 1: Base64
  return Buffer.from(binaryData).toString('base64')

  // Option 2: Data URL
  return `data:application/octet-stream;base64,${base64Data}`
}
```

### Q: How do I handle different versions of my format?

**A:** Include version information in your export and check it on import:

```typescript
// Export
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  return JSON.stringify({
    version: '2.0',
    format: 'myformat',
    data: doc.snapshot
  })
}

// Import
async import(content: string): Promise<TGraphDoc> {
  const parsed = JSON.parse(content)

  if (parsed.version === '1.0') {
    return this.importV1(parsed)
  } else if (parsed.version === '2.0') {
    return this.importV2(parsed)
  } else {
    throw new Error(`Unsupported version: ${parsed.version}`)
  }
}
```

### Q: Can plugins modify the document during import?

**A:** Yes, you have full control over the returned `TGraphDoc`. You can:

- Auto-layout nodes
- Assign default colors
- Generate IDs
- Add metadata

```typescript
async import(content: string): Promise<TGraphDoc> {
  const doc = this.parseContent(content)

  // Auto-layout if no positions specified
  if (doc.snapshot.nodes.some(n => !n.position)) {
    doc.snapshot = await this.autoLayout(doc.snapshot)
  }

  return doc
}
```

### Q: How do I debug my plugin?

**A:** Use these techniques:

1. **Add logging:**

```typescript
async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  console.log('Exporting document:', doc.title)
  console.log('Node count:', doc.snapshot.nodes.length)

  const result = this.process(doc)
  console.log('Export result length:', result.length)

  return result
}
```

2. **Use the test file directly:**

```bash
npx tsx -e "
import { pluginRegistry } from './src/core/plugins'
const plugin = pluginRegistry.getExportPlugin('myformat')
console.log(plugin)
"
```

3. **Write focused unit tests:**
   Test one feature at a time to isolate issues.

### Q: Can I create a plugin that works with both export and import?

**A:** Yes, create a class that implements both interfaces:

```typescript
export class BidirectionalPlugin implements IExportPlugin, IImportPlugin {
  format = 'myformat'
  description = 'My format with import and export'
  extension = '.myext'
  extensions = ['.myext']

  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    // Export logic
  }

  async import(content: string): Promise<TGraphDoc> {
    // Import logic
  }
}

// Register as both
const plugin = new BidirectionalPlugin()
pluginRegistry.registerExportPlugin(plugin)
pluginRegistry.registerImportPlugin(plugin)
```

## Additional Resources

### TypeScript Types Reference

Key types used in plugins:

```typescript
// Document structure
type TGraphDoc = {
  kind: 'orchestrator.graph'
  version: string
  title: string
  theme: 'light' | 'dark' | 'neutral' | 'blueprint' | 'pastel'
  snapshot: TGraphState
  events: TGraphEvent[]
  configuration?: {
    nodeTypes?: TNodeTypeConfig[]
    appearance?: AppearanceConfig
    layout?: LayoutConfig
  }
}

// State (snapshot at a point in time)
type TGraphState = {
  nodes: TGraphNode[]
  edges: TGraphEdge[]
}

// Node
type TGraphNode = {
  id: string
  type: string
  label: string
  position: { x: number; y: number }
  data: {
    description?: string
    notes?: string
    bgColor?: string
    textColor?: string
    [key: string]: any
  }
}

// Edge
type TGraphEdge = {
  id: string
  source: string
  target: string
  label?: string
  style?: {
    dashed?: boolean
    animated?: boolean
    color?: string
    width?: number
  }
}

// Configuration
type TTypographConfig = {
  nodeTypes: TNodeTypeConfig[]
}

type TNodeTypeConfig = {
  type: string
  label: string
  description?: string
  style?: {
    bgColor?: string
    textColor?: string
    borderColor?: string
  }
  icon?: string
}
```

### Plugin Template Repository

For a complete plugin template, see the examples in this guide or refer to the built-in plugins:

- `src/core/plugins/exporters/jsonExporter.ts` - Simple export
- `src/core/plugins/exporters/htmlExporter.ts` - Complex export with escaping
- `src/core/plugins/importers/jsonImporter.ts` - Import with migration

### Community Plugins

Check the repository discussions for community-contributed plugins and share your own!

## Future Enhancements

1. **Node Action Plugins** - Custom actions on nodes
2. **Code Generator Plugins** - Generate code from diagrams
3. **Validation Plugins** - Validate diagram structure
4. **Transform Plugins** - Transform diagrams programmatically
5. **Remote Plugins** - Load plugins from URLs or NPM packages
6. **Plugin Marketplace** - Discover and install community plugins
7. **Plugin Configuration UI** - Configure plugins from the UI
8. **Streaming Exports** - Support for very large diagrams
9. **Incremental Imports** - Import and merge with existing diagrams
10. **Plugin Hooks** - Lifecycle hooks for advanced use cases

### Markdown Preview Roadmap

The current runtime renders supported Markdown previews as complete documents; it
does not use occlusion culling or virtualized blocks. As an interim safety
boundary, preview rendering stops above 100,000 characters or 4,000 lines while
editing remains available.

#### Preview-initiated document edits

The description editor owns a single host path —
`applyPreviewDocumentEdit(nextValue)` — for any rewrite of the markdown that did
not come from the user typing. Preview affordances (the code-block Format button
today, task-list toggles later) compute a next document value and hand it to that
path. The host then:

1. Maps the caret through the edit so it keeps pointing at the same characters.
2. Re-anchors both panes to the source lines they were showing, rather than to a
   raw `scrollTop`. Preserving a pixel offset is only correct when the rewrite is
   below the viewport; rewriting a block above it changes the height of everything
   under it, so the same offset then frames different content and the panes drift.
3. Keeps the panes in scroll-sync mode rather than cursor-sync mode, because the
   request came from the preview and not from the caret.

Interactive controls rendered into the preview must go through
`PreviewActionButton` (or otherwise call `preventDefault` on mousedown). Letting
the control take focus blurs the editor, and the re-render that follows replaces
the control between mousedown and mouseup, so the click never lands.

Plugins that want to edit markdown from the preview should therefore:

- Produce one next document value per user action (a single localized rewrite),
  not a stream of intermediate values.
- Prefer editing a bounded source span — a fenced block, a single task-list item —
  over rewriting the whole document. The caret and line mappers assume a single
  replaced span; wholesale replacements degrade to "the whole document changed",
  which is the honest answer when the text no longer corresponds.
- Hand that value to the host. Do not call the editor's `onChange` directly, and
  do not attempt to restore the caret or the scroll yourself.

The Format button on fenced code blocks is the reference implementation: an
`ICodeBlockFormatterPlugin` returns the formatted block content, the host splices
it in with `replaceCodeBlockBySourceLines`, and `applyPreviewDocumentEdit` takes
care of the view.

The following work is intentionally deferred:

1. **Measured block virtualization** - Profile representative documents before
   introducing block-level virtualization or occlusion culling. Any solution must
   preserve source anchors, bidirectional scroll synchronization, selection,
   find-in-page behavior, and variable-height Mermaid and visualization blocks.
2. **Renderer measurement contract** - Keep measured DOM height authoritative.
   Add a renderer height estimate or measurement interface only if virtualization
   requires a pre-render estimate across the plugin boundary; do not require every
   renderer to predict layout preemptively.
3. **Editable preview checklists** - Support Markdown task-list toggles directly
   in document preview, preferably as a built-in plugin that maps each explicit
   checkbox action to one source edit and routes it through
   `applyPreviewDocumentEdit`, rather than exposing a broad document update
   operation.
