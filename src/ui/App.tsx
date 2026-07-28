import { ReactFlowProvider } from '@xyflow/react'
import { useState } from 'react'
import '@xyflow/react/dist/style.css'

import { hasRemoteShareDocumentUrl } from '../core/share'
import { useKonamiUnlock } from './hooks/useKonamiUnlock'
import { LandingPage } from './LandingPage'
import { Shell } from './shell/Shell'

export default function App() {
  const easterEggsUnlocked = useKonamiUnlock()
  const hasSavedDoc = !!localStorage.getItem('diagram-manager.doc')
  const isLocal =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const searchParams = new URLSearchParams(window.location.search ?? '')
  const forceLanding = searchParams.get('landing') === 'true'
  // Match share boot: whitespace-only ?url= is treated as absent.
  const hasShareUrl = hasRemoteShareDocumentUrl(window.location.search)

  const [showLanding, setShowLanding] = useState(
    !hasShareUrl && ((!hasSavedDoc && !isLocal) || forceLanding)
  )

  if (showLanding) {
    return (
      <LandingPage
        easterEggsUnlocked={easterEggsUnlocked}
        onLaunch={() => {
          // Clear landing param so reload doesn't force landing again
          const url = new URL(window.location.href)
          url.searchParams.delete('landing')
          window.history.replaceState({}, '', url.toString())
          setShowLanding(false)
        }}
      />
    )
  }

  return (
    <ReactFlowProvider>
      <Shell tronAudioSrc="/tron_theme_audio.mp3" tronThemesUnlocked={easterEggsUnlocked} />
    </ReactFlowProvider>
  )
}
