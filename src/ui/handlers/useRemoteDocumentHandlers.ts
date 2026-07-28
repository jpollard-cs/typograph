import { useCallback, useEffect, useRef, useState } from 'react'

import {
  buildShareLink,
  fetchRemoteDocument,
  readShareQueryParams,
  RemoteDocumentError,
} from '../../core/share'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import type { ShareUrlModalMode } from '../ShareUrlModal'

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
  shareModalMode: ShareUrlModalMode | null
  closeShareModal: () => void
  handleOpenFromUrl: () => void
  handleCopyShareLink: () => void
  submitOpenFromUrl: (values: { url: string; integrity?: string }) => Promise<void>
  submitCopyShareLink: (values: { url: string; integrity?: string }) => Promise<void>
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
  const [shareModalMode, setShareModalMode] = useState<ShareUrlModalMode | null>(null)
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

  const handleOpenFromUrl = useCallback(() => {
    setShareModalMode('open')
  }, [])

  const handleCopyShareLink = useCallback(() => {
    setShareModalMode('copy')
  }, [])

  const closeShareModal = useCallback(() => {
    setShareModalMode(null)
  }, [])

  const submitOpenFromUrl = useCallback(
    async ({ url, integrity }: { url: string; integrity?: string }) => {
      await commitRemoteDocument(url, integrity)
    },
    [commitRemoteDocument]
  )

  const submitCopyShareLink = useCallback(
    async ({ url, integrity }: { url: string; integrity?: string }) => {
      const link = buildShareLink({
        siteOrigin: window.location.origin,
        documentUrl: url,
        integrity,
      })
      await copyText(link)
    },
    []
  )

  const dismissRemoteBanner = useCallback(() => {
    setShowRemoteBanner(false)
  }, [])

  return {
    remoteSourceUrl,
    remoteSessionActive,
    dismissRemoteBanner,
    showRemoteBanner,
    shareModalMode,
    closeShareModal,
    handleOpenFromUrl,
    handleCopyShareLink,
    submitOpenFromUrl,
    submitCopyShareLink,
  }
}
