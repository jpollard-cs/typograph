import React from 'react'
import ReactDOM from 'react-dom/client'

import { registerViewerPlugins } from './core/plugins/viewer'
import App from './ui/App'
import { installRuntimeErrorInstrumentation } from './ui/diagnostics/runtimeErrorLog'
import './index.css'
import './ui/styles/cycle-highlight.css'

// Prism.js syntax highlighting theme
import 'prismjs/themes/prism.css'

// Initialize application for Viewer Mode
// We use registerViewerPlugins() instead of registerBuiltinPlugins()
// to avoid including the HtmlExportPlugin which causes circular dependencies
installRuntimeErrorInstrumentation()
registerViewerPlugins()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
