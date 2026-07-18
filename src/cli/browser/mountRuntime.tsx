import './strictCsp'

import React from 'react'
import ReactDOM from 'react-dom/client'

import { CliRuntimeApp } from './CliRuntimeApp'
import { CliRuntimeClient, type CliRuntimeMode } from './runtimeClient'
import { registerCliRuntimePlugins } from './runtimePlugins'
import '../../index.css'
import '../../ui/styles/cycle-highlight.css'
import './runtime.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import '@xyflow/react/dist/style.css'
import 'prismjs/themes/prism.css'

function renderFailure(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <main className="cli-runtime-error" role="alert">
      <h1>Unable to open this diagram</h1>
      <p>{message}</p>
    </main>
  )
}

export async function mountRuntime(mode: CliRuntimeMode): Promise<void> {
  try {
    const client = await CliRuntimeClient.connect(mode)
    client.install()
    registerCliRuntimePlugins()
    document.body.dataset.typographRuntime = mode
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <CliRuntimeApp client={client} />
      </React.StrictMode>
    )
  } catch (error) {
    renderFailure(error)
  }
}
