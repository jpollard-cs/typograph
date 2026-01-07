import { ReactFlowProvider } from '@xyflow/react'
import { useState } from 'react'

import '@xyflow/react/dist/style.css'

import { LandingPage } from './LandingPage'
import { Shell } from './shell/Shell'

export default function App() {
  const hasSavedDoc = !!localStorage.getItem('diagram-manager.doc')
  const isLocal =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const forceLanding = new URLSearchParams(window.location.search).get('landing') === 'true'

  console.log('App init:', { hasSavedDoc, isLocal, forceLanding, search: window.location.search })

  const [showLanding, setShowLanding] = useState((!hasSavedDoc && !isLocal) || forceLanding)

  if (showLanding) {
    return <LandingPage onLaunch={() => setShowLanding(false)} />
  }

  return (
    <ReactFlowProvider>
      <Shell />
    </ReactFlowProvider>
  )
}
