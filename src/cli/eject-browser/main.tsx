import '../browser/strictCsp'

import ReactDOM from 'react-dom/client'

import { parseCanonicalDocument, serializeDocument } from '../../core/document'
import { PortableViewer } from '../../ui/viewer/PortableViewer'
import '../../index.css'
import '../../ui/styles/cycle-highlight.css'
import '../../ui/viewer/portable-viewer.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import '@xyflow/react/dist/style.css'
import 'prismjs/themes/prism.css'

function metaContent(name: string): string {
  const value = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content
  if (!value) throw new Error(`Missing ${name} metadata`)
  return value
}

function renderFailure(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <main className="cli-runtime-error" role="alert">
      <h1>Unable to open this diagram</h1>
      <p>{message}</p>
    </main>
  )
}

try {
  const envelope = document.getElementById('typograph-document')
  if (!(envelope instanceof HTMLScriptElement)) {
    throw new Error('The embedded Typograph document is missing.')
  }

  const canonical = parseCanonicalDocument(JSON.parse(envelope.textContent ?? '') as unknown)
  const sourceJson = serializeDocument(canonical)
  const runtimeVersion = metaContent('typograph-runtime-version')
  document.title = canonical.title ? `${canonical.title} - Typograph` : 'Typograph Diagram'

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <PortableViewer document={canonical} runtimeVersion={runtimeVersion} sourceJson={sourceJson} />
  )
} catch (error) {
  renderFailure(error)
}
