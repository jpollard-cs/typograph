import React from 'react'
import ReactDOM from 'react-dom/client'

import App from './ui/App'
import './index.css'

import { registerBuiltinPlugins, registerDemoPlugins } from './core/plugins'

// Initialize application
// Top-level await is supported in modern Vite/Browsers
registerBuiltinPlugins()
await registerDemoPlugins()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
