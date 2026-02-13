import React from 'react'
import ReactDOM from 'react-dom/client'

import { registerBuiltinPlugins, registerDemoPlugins } from './core/plugins'
import App from './ui/App'
import { installRuntimeErrorInstrumentation } from './ui/diagnostics/runtimeErrorLog'
import './index.css'
import './ui/styles/cycle-highlight.css'

// Prism.js syntax highlighting theme
import 'prismjs/themes/prism.css'

// Initialize application
// Top-level await is supported in modern Vite/Browsers
installRuntimeErrorInstrumentation()
registerBuiltinPlugins()
await registerDemoPlugins()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
