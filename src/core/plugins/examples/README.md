# Plugin Examples

This directory contains example plugins that demonstrate how to create custom export and import plugins for Typograph.

## Why Examples Instead of Built-in?

These plugins are provided as examples rather than built-in plugins because:

1. **Flexible Node Types**: Typograph's node types are designed to be flexible and domain-specific. The mappings in these examples may not match your use case.
2. **Customization**: You should customize these examples to match your specific domain and requirements.
3. **Learning Resource**: These serve as templates and learning resources for creating your own plugins.

## Demo Mode

For GitHub Pages and demo builds, example plugins can be automatically enabled using the `VITE_ENABLE_DEMO_PLUGINS` environment variable:

```bash
# Enable demo plugins for local development
VITE_ENABLE_DEMO_PLUGINS=true npm run dev

# Or build with demo plugins
VITE_ENABLE_DEMO_PLUGINS=true npm run build
```

When enabled, example plugins are automatically registered and appear in the File menu.

## Available Examples

### Mermaid Export Plugin

**File**: `mermaidExporter.ts`  
**Format**: Mermaid flowchart (`.mmd`)  
**Tests**: `mermaidExporter.test.ts`

Exports Typograph diagrams to Mermaid flowchart format with node type mappings:
- `service`, `agent` → Rectangle
- `database`, `storage` → Cylinder
- `queue`, `eventbus` → Stadium
- `domain` → Hexagon
- `tool` → Asymmetric
- `repo` → Trapezoid

**To use in your app:**

```typescript
import { pluginRegistry, MermaidExportPlugin } from './core/plugins'

// Register the plugin
pluginRegistry.registerExportPlugin(new MermaidExportPlugin())

// Now it's available for export
const plugin = pluginRegistry.getExportPlugin('mermaid')
const output = await plugin.export(doc, config)
```

**To use in CLI:**

First, register it in your app initialization, then:

```bash
npx tsx src/cli/cli.ts export diagram.json -f mermaid -o output.mmd
```

## Creating Your Own Plugin

See the comprehensive guide in `docs/PLUGIN_ARCHITECTURE.md` for:
- Step-by-step plugin creation
- Interface documentation
- Testing strategies
- Best practices

## Running Example Tests

```bash
npm test -- src/core/plugins/examples
```

## Customizing Examples

1. Copy the example plugin to your own file
2. Modify the node type mappings to match your domain
3. Update the format identifier and description
4. Add your own tests
5. Register in your application

Example:

```typescript
export class MyCustomExportPlugin implements IExportPlugin {
  format = 'myformat'
  description = 'My custom export format'
  extension = '.myext'
  
  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    // Your custom logic here
  }
  
  private getNodeShape(type: string) {
    // Map YOUR domain-specific types
    const shapes = {
      'frontend': { open: '[', close: ']' },
      'backend': { open: '[(', close: ')]' },
      'api': { open: '{{', close: '}}' },
      // etc.
    }
    return shapes[type] || { open: '[', close: ']' }
  }
}
```
