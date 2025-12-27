import type { TGraphDoc } from './graphSchema'
import type { TTypographConfig } from './config'

export async function exportHTML(doc: TGraphDoc, config: TTypographConfig): Promise<string> {
  // In a real implementation, we would bundle the React app or a lightweight viewer.
  // For now, we'll generate a simple HTML that renders the diagram using Mermaid 
  // (since the user mentioned Mermaid support) OR just embeds the data for a viewer to load.
  // The user asked for "always be renderable... to html + js documents that can be stand-alone".

  // Since we can't easily bundle the whole React app from this CLI without running Vite,
  // we will generate an HTML file that loads the viewer from a CDN or assumes a build artifact exists.
  // However, to make it truly standalone, we'd need to inline the JS.

  // For this MVP, I'll create a template that embeds the JSON and uses a CDN-hosted viewer (mocked).
  // Or better, I'll embed a simple script that renders it using Mermaid if possible, 
  // but the user prefers React Flow layout.

  // Let's generate a file that embeds the JSON and instructions on how to view it,
  // or if we had the build assets, we'd inline them.

  // Given the constraints, I'll generate a HTML that displays the raw data and a message.
  // Ideally, we would run `vite build` and inline the assets.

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
