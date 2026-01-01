import type { TTypographConfig } from '../../config'
import type { TGraphDoc } from '../../graphSchema'
import type { IExportPlugin } from '../types'

/**
 * Get the pre-built export template
 * This reads the bundled single-file HTML template created by vite.config.export.ts
 */
async function getExportTemplate(): Promise<string> {
  try {
    // In production build, load the template from the dist-export-template directory
    const response = await fetch('/dist-export-template/index.html')
    if (!response.ok) {
      throw new Error(`Failed to load export template: ${response.statusText}`)
    }
    return await response.text()
  } catch (error) {
    // If template file is not found, return a minimal fallback template
    console.error('Could not load export template, using fallback:', error)
    return getFallbackTemplate()
  }
}

/**
 * Fallback template used when the main export template cannot be loaded
 */
function getFallbackTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Diagram Export</title>
  <style>
    body { 
      font-family: system-ui, sans-serif; 
      padding: 40px;
      max-width: 800px;
      margin: 0 auto;
    }
    pre { 
      background: #f5f5f5; 
      padding: 20px; 
      border-radius: 8px; 
      overflow: auto;
      border: 1px solid #ddd;
    }
    .error {
      background: #fee;
      border: 1px solid #fcc;
      padding: 20px;
      border-radius: 8px;
      margin-bottom: 20px;
    }
  </style>
</head>
<body>
  <div class="error">
    <h2>⚠️ Export Template Not Available</h2>
    <p>The interactive export template could not be loaded. This export contains the diagram data in JSON format only.</p>
    <p>To get a fully interactive export, please ensure the application is built with: <code>pnpm run build:export-template</code></p>
  </div>
  <h1>Diagram Data</h1>
  <pre><script>document.write(JSON.stringify(__EMBEDDED_DIAGRAM__, null, 2))</script></pre>
  <script>
    window.__EMBEDDED_DIAGRAM__ = __EMBEDDED_DIAGRAM__;
    console.log('Diagram data:', __EMBEDDED_DIAGRAM__);
  </script>
</body>
</html>`
}

/**
 * Export plugin for HTML format (standalone interactive HTML document)
 */
export class HtmlExportPlugin implements IExportPlugin {
  format = 'html'
  description = 'Standalone interactive HTML with embedded diagram'
  menuLabel = 'Export Standalone HTML'
  extension = '.html'

  private templateCache: string | null = null

  async export(doc: TGraphDoc, _config: TTypographConfig): Promise<string> {
    // Load the template (cached after first load)
    if (!this.templateCache) {
      this.templateCache = await getExportTemplate()
    }

    const template = this.templateCache

    // Serialize the document data
    const serializedDoc = JSON.stringify(doc)

    // Replace all instances of the placeholder with the actual data
    // We use a global replace to handle multiple occurrences
    const result = template.replace(/__EMBEDDED_DIAGRAM__/g, serializedDoc)

    return result
  }
}
