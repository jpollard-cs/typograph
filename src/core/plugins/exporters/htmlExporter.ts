import type { TTypographConfig } from '../../config'
import type { TGraphDoc } from '../../graphSchema'
import type { IExportPlugin } from '../types'

/**
 * Export plugin for HTML format (standalone HTML document)
 */
export class HtmlExportPlugin implements IExportPlugin {
  format = 'html'
  description = 'Standalone HTML document with embedded diagram'
  menuLabel = 'Export HTML'
  extension = '.html'

  async export(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
    const serializedDoc = JSON.stringify(doc, null, 2)
    const serializedConfig = JSON.stringify(config, null, 2)

    // Escape HTML entities to prevent XSS
    const escapeHtml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')

    const titleEscaped = escapeHtml(doc.title)

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${titleEscaped}</title>
  <style>
    body { font-family: system-ui, sans-serif; padding: 20px; }
    pre { background: #f5f5f5; padding: 15px; border-radius: 5px; overflow: auto; }
  </style>
</head>
<body>
  <h1>${titleEscaped}</h1>
  <p>This is a standalone export of the diagram.</p>
  
  <h2>Configuration</h2>
  <pre>${escapeHtml(serializedConfig)}</pre>
  
  <h2>Diagram Data</h2>
  <pre>${escapeHtml(serializedDoc)}</pre>
  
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
