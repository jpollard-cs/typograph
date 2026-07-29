import { useCallback, useEffect, useRef, useState } from 'react'

import { shareFocusRequestFromQuery, type ShareFocusRequest } from './shareFocus'
import {
  buildShareLink,
  fetchRemoteDocument,
  hasRemoteShareDocumentUrl,
  readShareQueryParams,
  RemoteDocumentError,
  type ShareCvdParam,
  type ShareThemeParam,
} from '../../core/share'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import type { VisualizationShareFocus } from '../share/VisualizationShareContext'
import type { ShareUrlModalMode } from '../ShareUrlModal'

export interface UseRemoteDocumentHandlersOptions {
  replaceDocument: (doc: GraphDocument) => Promise<{ ok: true } | { ok: false; error: string }>
  /** When false, skip boot-time `?url=` load (e.g. still hydrating local doc). */
  ready: boolean
  onLoadSuccess?: () => void
  /** Optional prefs included when building authored share links. */
  shareLinkDefaults?: {
    theme?: ShareThemeParam | null
    cvd?: ShareCvdParam | null
    embed?: boolean
  }
}

export interface UseRemoteDocumentHandlersReturn {
  remoteSourceUrl: string | null
  remoteSessionActive: boolean
  dismissRemoteBanner: () => void
  showRemoteBanner: boolean
  /**
   * True after boot-time `?url=` finishes (success or failure), or immediately
   * when there is no share URL. Share focus should wait for this.
   */
  shareBootSettled: boolean
  /** Boot-time share focus / embed prefs from the query string (if present). */
  pendingShareFocus: ShareFocusRequest | null
  clearPendingShareFocus: () => void
  shareModalMode: ShareUrlModalMode | null
  /** When set, copy-modal submit includes this node/block focus. */
  pendingVisualizationShare: VisualizationShareFocus | null
  closeShareModal: () => void
  handleOpenFromUrl: () => void
  handleCopyShareLink: () => void
  /** Open copy modal to attach a raw URL, then copy a focused viz share link. */
  handleCopyVisualizationShareLink: (focus: VisualizationShareFocus) => void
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
  shareLinkDefaults,
}: UseRemoteDocumentHandlersOptions): UseRemoteDocumentHandlersReturn {
  const [remoteSourceUrl, setRemoteSourceUrl] = useState<string | null>(null)
  const [remoteSessionActive, setRemoteSessionActive] = useState(false)
  const [showRemoteBanner, setShowRemoteBanner] = useState(false)
  const [shareBootSettled, setShareBootSettled] = useState(() => {
    if (typeof window === 'undefined') return true
    return !hasRemoteShareDocumentUrl(window.location.search)
  })
  const [pendingShareFocus, setPendingShareFocus] = useState<ShareFocusRequest | null>(null)
  const [shareModalMode, setShareModalMode] = useState<ShareUrlModalMode | null>(null)
  const [pendingVisualizationShare, setPendingVisualizationShare] =
    useState<VisualizationShareFocus | null>(null)
  const bootLoadStartedRef = useRef(false)
  const bootGenerationRef = useRef(0)
  const shareLinkDefaultsRef = useRef(shareLinkDefaults)
  shareLinkDefaultsRef.current = shareLinkDefaults

  const commitRemoteDocument = useCallback(
    async (sourceUrl: string, integrity?: string | null) => {
      const result = await fetchRemoteDocument(sourceUrl, { integrity })
      const restored = GraphDocumentMapper.toDomain(result.doc)
      const replaced = await replaceDocument(restored)
      if (!replaced.ok) {
        throw new Error(replaced.error || 'Failed to load remote document into the editor.')
      }
      setRemoteSourceUrl(result.finalUrl)
      setRemoteSessionActive(true)
      setShowRemoteBanner(true)
      onLoadSuccess?.()
    },
    [replaceDocument, onLoadSuccess]
  )

  const replaceDocumentRef = useRef(replaceDocument)
  replaceDocumentRef.current = replaceDocument
  const onLoadSuccessRef = useRef(onLoadSuccess)
  onLoadSuccessRef.current = onLoadSuccess

  useEffect(() => {
    if (!ready || bootLoadStartedRef.current) return
    if (typeof window === 'undefined') return

    const params = readShareQueryParams(window.location.search)
    const focusRequest = shareFocusRequestFromQuery(params)

    // Theme / CVD / embed can apply even before (or without) a successful fetch.
    if (
      focusRequest.theme ||
      focusRequest.cvd ||
      focusRequest.embed ||
      focusRequest.nodeId ||
      focusRequest.block
    ) {
      setPendingShareFocus(focusRequest)
    }

    if (!params.url) {
      setShareBootSettled(true)
      return
    }

    bootLoadStartedRef.current = true
    setShareBootSettled(false)
    const generation = ++bootGenerationRef.current
    let cancelled = false

    void (async () => {
      try {
        const result = await fetchRemoteDocument(params.url!, {
          integrity: params.integrity,
        })
        // Strict Mode remounts cancel the in-flight boot; do not commit into a
        // disposed tree (that can leave window.graphService on the placeholder).
        if (cancelled || generation !== bootGenerationRef.current) return

        const restored = GraphDocumentMapper.toDomain(result.doc)
        const success = await replaceDocumentRef.current(restored)
        if (!success) {
          throw new Error('Failed to load remote document into the editor.')
        }
        if (cancelled || generation !== bootGenerationRef.current) return

        setRemoteSourceUrl(result.finalUrl)
        setRemoteSessionActive(true)
        setShowRemoteBanner(true)
        onLoadSuccessRef.current?.()
      } catch (error) {
        if (cancelled || generation !== bootGenerationRef.current) return
        console.error('Remote URL load failed:', error)
        // Keep theme/cvd/embed; drop node/block focus that cannot be applied.
        setPendingShareFocus((prev) =>
          prev
            ? {
                nodeId: null,
                block: null,
                theme: prev.theme,
                cvd: prev.cvd,
                embed: prev.embed,
              }
            : null
        )
        window.alert(formatRemoteError(error))
      } finally {
        if (!cancelled && generation === bootGenerationRef.current) {
          setShareBootSettled(true)
        }
      }
    })()

    return () => {
      cancelled = true
      // Allow a remount (Strict Mode) to start a fresh boot fetch against the
      // live service / repository instead of completing into a disposed tree.
      bootLoadStartedRef.current = false
    }
  }, [ready])

  const handleOpenFromUrl = useCallback(() => {
    setPendingVisualizationShare(null)
    setShareModalMode('open')
  }, [])

  const handleCopyShareLink = useCallback(() => {
    setPendingVisualizationShare(null)
    setShareModalMode('copy')
  }, [])

  const handleCopyVisualizationShareLink = useCallback((focus: VisualizationShareFocus) => {
    setPendingVisualizationShare(focus)
    setShareModalMode('copy')
  }, [])

  const closeShareModal = useCallback(() => {
    setShareModalMode(null)
    setPendingVisualizationShare(null)
  }, [])

  const submitOpenFromUrl = useCallback(
    async ({ url, integrity }: { url: string; integrity?: string }) => {
      await commitRemoteDocument(url, integrity)
      setShareBootSettled(true)
    },
    [commitRemoteDocument]
  )

  const submitCopyShareLink = useCallback(
    async ({ url, integrity }: { url: string; integrity?: string }) => {
      const defaults = shareLinkDefaultsRef.current
      const focus = pendingVisualizationShare
      const link = buildShareLink({
        // Pass href (not origin) so GitHub Pages `/repo/` base path is kept.
        siteOrigin: window.location.href,
        documentUrl: url,
        integrity,
        ...(focus
          ? {
              node: focus.nodeId,
              block: focus.block,
              theme: defaults?.theme ?? undefined,
              cvd: defaults?.cvd ?? undefined,
              embed: defaults?.embed || undefined,
            }
          : {}),
      })
      await copyText(link)
      // Remember URL for prefilling later share dialogs (does not start a remote session).
      setRemoteSourceUrl((current) => current ?? url.trim())
    },
    [pendingVisualizationShare]
  )

  const dismissRemoteBanner = useCallback(() => {
    setShowRemoteBanner(false)
  }, [])

  const clearPendingShareFocus = useCallback(() => {
    setPendingShareFocus(null)
  }, [])

  return {
    remoteSourceUrl,
    remoteSessionActive,
    dismissRemoteBanner,
    showRemoteBanner,
    shareBootSettled,
    pendingShareFocus,
    clearPendingShareFocus,
    shareModalMode,
    pendingVisualizationShare,
    closeShareModal,
    handleOpenFromUrl,
    handleCopyShareLink,
    handleCopyVisualizationShareLink,
    submitOpenFromUrl,
    submitCopyShareLink,
  }
}
