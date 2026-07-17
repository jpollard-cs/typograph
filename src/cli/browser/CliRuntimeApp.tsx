import { ReactFlowProvider } from '@xyflow/react'
import { useSyncExternalStore } from 'react'

import { CliRuntimeClient } from './runtimeClient'
import { Shell } from '../../ui/shell/Shell'

interface CliRuntimeAppProps {
  client: CliRuntimeClient
}

function SaveStatus({ client }: CliRuntimeAppProps) {
  const status = useSyncExternalStore(
    client.subscribeToSaveStatus,
    client.getSaveStatus,
    client.getSaveStatus
  )
  const label =
    client.mode === 'viewer'
      ? 'Read only'
      : status.state === 'saving'
        ? 'Saving'
        : status.state === 'error'
          ? 'Save blocked'
          : 'Saved locally'

  return (
    <div
      className={`cli-runtime-status cli-runtime-status-${status.state}`}
      aria-live="polite"
      title={status.state === 'error' ? status.message : undefined}
    >
      {label}
    </div>
  )
}

export function CliRuntimeApp({ client }: CliRuntimeAppProps) {
  return (
    <ReactFlowProvider>
      <Shell
        readOnly={client.mode === 'viewer'}
        statusIndicator={<SaveStatus client={client} />}
        tronMusicUnlocked={false}
      />
    </ReactFlowProvider>
  )
}
