import React from 'react'
import ReactDOM from 'react-dom/client'

import { DocsPage } from './ui/docs/DocsPage'
import './ui/docs/docs.css'
import './ui/docs/architectureGuides.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DocsPage />
  </React.StrictMode>
)
