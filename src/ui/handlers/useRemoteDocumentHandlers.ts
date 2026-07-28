import { useCallback, useEffect, useRef, useState } from 'react'

import {
  buildShareLink,
  fetchRemoteDocument,
  readShareQueryParams,
  RemoteDocumentError,
} from '../../core/share'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

export interface UseRemoteDocumentHandlersOptions {
  replaceDocument: (doc: GraphDocument) => Promise<boolean>
  /** When false, skip boot-time `?url=` load (e.g. still hydrating local doc). */
  ready: boolean
  onLoadSuccess?: () => void
}

export interface UseRemoteDocumentHandlersReturn {
  remoteSourceUrl: string | null
  remoteSessionActive: boolean
  dismissRemoteBanner: () => void
  showRemoteBanner: boolean
  handleOpenFromUrl: () => Promise<void>
  handleCopyShareLink: () => Promise<void>
}

function formatRemoteError(error: unknown): string {
  if (error instanceof RemoteDocumentError) {
    return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  window.prompt('Copy this share link:', text)
}

/**
 * Open / share remote Typograph documents via allowlisted raw HTTPS URLs.
 */
export function useRemoteDocumentHandlers({
  replaceDocument,
  ready,
  onLoadSuccess,
}: UseRemoteDocumentHandlersOptions): UseRemoteDocumentHandlersReturn {
  const [remoteSourceUrl, setRemoteSourceUrl] = useState<string | null>(null)
  const [remoteSessionActive, setRemoteSessionActive] = useState(false)
  const [showRemoteBanner, setShowRemoteBanner] = useState(false)
  const bootLoadStartedRef = useRef(false)

  const commitRemoteDocument = useCallback(
    async (sourceUrl: string, integrity?: string | null) => {
      const result = await fetchRemoteDocument(sourceUrl, { integrity })
      const restored = GraphDocumentMapper.toDomain(result.doc)
      const success = await replaceDocument(restored)
      if (!success) {
        throw new Error('Failed to load remote document into the editor.')
      }
      setRemoteSourceUrl(result.finalUrl)
      setRemoteSessionActive(true)
      setShowRemoteBanner(true)
      onLoadSuccess?.()
    },
    [replaceDocument, onLoadSuccess]
  )

  useEffect(() => {
    if (!ready || bootLoadStartedRef.current) return
    if (typeof window === 'undefined') return

    const { url, integrity } = readShareQueryParams(window.location.search)
    if (!url) return

    bootLoadStartedRef.current = true
    void (async () => {
      try {
        await commitRemoteDocument(url, integrity)
      } catch (error) {
        console.error('Remote URL load failed:', error)
        window.alert(formatRemoteError(error))
      }
    })()
  }, [ready, commitRemoteDocument])

  const handleOpenFromUrl = useCallback(async () => {
    const raw = window.prompt(
      'Open from URL\n\nPaste a raw HTTPS URL from raw.githubusercontent.com or gist.githubusercontent.com:'
    )
    if (raw == null) return
    const trimmed = raw.trim()
    if (!trimmed) return

    try {
      await commitRemoteDocument(trimmed)
    } catch (error) {
      console.error('Open from URL failed:', error)
      window.alert(formatRemoteError(error))
    }
  }, [commitRemoteDocument])

  const handleCopyShareLink = useCallback(async () => {
    let documentUrl = remoteSourceUrl
    if (!documentUrl) {
      const raw = window.prompt(
        'Copy share link\n\nPaste the public raw HTTPS URL for this document (GitHub raw or Gist raw). Host the file yourself first — Typograph only builds a link to it:'
      )
      if (raw == null) return
      documentUrl = raw.trim()
      if (!documentUrl) return
    }

    const integrityRaw = window.prompt('Optional integrity (sha256-…)\n\nLeave blank to skip:', '')
    if (integrityRaw == null) return

    try {
      const link = buildShareLink({
        siteOrigin: window.location.origin,
        documentUrl,
        integrity: integrityRaw.trim() || undefined,
      })
      await copyText(link)
      window.alert('Share link copied to clipboard.')
    } catch (error) {
      console.error('Copy share link failed:', error)
      window.alert(formatRemoteError(error))
    }
  }, [remoteSourceUrl])

  const dismissRemoteBanner = useCallback(() => {
    setShowRemoteBanner(false)
  }, [])

  return {
    remoteSourceUrl,
    remoteSessionActive,
    dismissRemoteBanner,
    showRemoteBanner,
    handleOpenFromUrl,
    handleCopyShareLink,
  }
}
