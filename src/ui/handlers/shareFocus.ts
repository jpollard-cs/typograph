import {
  resolveBlockInMarkdown,
  type ParsedBlockSelector,
  type ResolvedBlockFocus,
  type ShareCvdParam,
  type ShareQueryParams,
  type ShareThemeParam,
} from '../../core/share'

export interface ShareFocusRequest {
  readonly nodeId: string | null
  readonly block: ParsedBlockSelector | null
  readonly theme: ShareThemeParam | null
  readonly cvd: ShareCvdParam | null
  readonly embed: boolean
}

export interface ShareFocusOutcome {
  readonly nodeId: string | null
  readonly nodeFound: boolean
  readonly block: ResolvedBlockFocus | null
  readonly blockRequested: boolean
  readonly warning: string | null
}

export function shareFocusRequestFromQuery(params: ShareQueryParams): ShareFocusRequest {
  return {
    nodeId: params.node?.trim() ? params.node.trim() : null,
    block: params.parsedBlock,
    theme: params.theme,
    cvd: params.cvd,
    embed: params.embed,
  }
}

export function resolveShareFocusOutcome(options: {
  request: ShareFocusRequest
  nodeExists: boolean
  markdown: string | null | undefined
}): ShareFocusOutcome {
  const { request, nodeExists, markdown } = options
  const blockRequested = request.block !== null

  if (request.nodeId && !nodeExists) {
    return {
      nodeId: request.nodeId,
      nodeFound: false,
      block: null,
      blockRequested,
      warning: 'Shared node not found in this document.',
    }
  }

  if (!request.block) {
    return {
      nodeId: request.nodeId,
      nodeFound: !request.nodeId || nodeExists,
      block: null,
      blockRequested: false,
      warning: null,
    }
  }

  if (!request.nodeId) {
    return {
      nodeId: null,
      nodeFound: true,
      block: null,
      blockRequested: true,
      warning: 'Diagram focus requires a node id (`node=`).',
    }
  }

  const block = resolveBlockInMarkdown(markdown, request.block)
  if (!block) {
    return {
      nodeId: request.nodeId,
      nodeFound: true,
      block: null,
      blockRequested: true,
      warning: 'Shared diagram not found in this node.',
    }
  }

  return {
    nodeId: request.nodeId,
    nodeFound: true,
    block,
    blockRequested: true,
    warning: null,
  }
}
