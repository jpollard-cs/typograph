import React from 'react'
import ReactDOM from 'react-dom/client'

import './ui/docs/docs.css'
import { PluginsPage } from './ui/plugins/PluginsPage'
import './ui/plugins/pluginProtocol.css'
import './ui/plugins/plugins.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PluginsPage />
  </React.StrictMode>
)
