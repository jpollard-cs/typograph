import type { IExportPlugin } from '../types'
import type { TGraphDoc } from '../../graphSchema'
import type { TTypographConfig } from '../../config'

/**
 * Export plugin for HTML format (standalone HTML document)
 */
export class HtmlExportPlugin implements IExportPlugin {
  format = 'html'
  description = 'Standalone HTML document with embedded diagram'
  extension = '.html'

  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    const serializedDoc = JSON.stringify(doc, null, 2)
    const serializedConfig = JSON.stringify(config, null, 2)

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${doc.title}</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 20px; }
    pre { background: #f5f5f5; padding: 15px; border-radius: 5px; overflow: auto; }
  </style>
</head>
<body>
  <h1>${doc.title}</h1>
  <p>This is a standalone export of the diagram.</p>
  
  <h2>Configuration</h2>
  <pre>${serializedConfig}</pre>
  
  <h2>Diagram Data</h2>
  <pre>${serializedDoc}</pre>
  
  <script>
    // In a full implementation, this script would initialize React Flow 
    // and render the diagram using the embedded data.
    const doc = ${serializedDoc};
    const config = ${serializedConfig};
    console.log('Loaded diagram', doc);
  </script>
</body>
</html>`
  }
}
