import type { DomainError } from '../../domain/shared/DomainError'

export type GraphCommandType =
  | 'AddNode'
  | 'RenameNode'
  | 'MoveNode'
  | 'ReparentNode'
  | 'ChangeNodeType'
  | 'SetNodeData'
  | 'CreateGroupWithChildren'
  | 'RemoveNodes'
  | 'AddEdge'
  | 'RelabelEdge'
  | 'RestyleEdge'
  | 'SetEdgeHandles'
  | 'RemoveEdge'

export interface CommandEnvelope<TType extends GraphCommandType, TPayload> {
  commandId: string
  baseVersion: number
  type: TType
  actorId: string
  createdAt: string
  payload: TPayload
}

export interface UpdateNodePatch {
  type?: string
  label?: string
  data?: unknown
  position?: { x: number; y: number }
  parentId?: string | null
}

export interface AddNodePayload {
  id?: string
  position: { x: number; y: number }
  data?: unknown
  type?: string
  label?: string
}

export type AddNodeCommand = CommandEnvelope<'AddNode', AddNodePayload>

export type RenameNodeCommand = CommandEnvelope<
  'RenameNode',
  {
    nodeId: string
    label: string
  }
>

export type MoveNodeCommand = CommandEnvelope<
  'MoveNode',
  {
    nodeId: string
    position: { x: number; y: number }
  }
>

export type ReparentNodeCommand = CommandEnvelope<
  'ReparentNode',
  {
    nodeId: string
    parentId: string | null
    position: { x: number; y: number }
  }
>

export type ChangeNodeTypeCommand = CommandEnvelope<
  'ChangeNodeType',
  {
    nodeId: string
    type: string
  }
>

export type SetNodeDataCommand = CommandEnvelope<
  'SetNodeData',
  {
    nodeId: string
    data: unknown
  }
>

export interface CreateGroupWithChildrenPayload {
  groupProps: {
    id: string
    position: { x: number; y: number }
    data?: unknown
    type?: string
    label?: string
    parentId?: string
  }
  childUpdates: Array<{
    nodeId: string
    position: { x: number; y: number }
  }>
}

export type CreateGroupWithChildrenCommand = CommandEnvelope<
  'CreateGroupWithChildren',
  CreateGroupWithChildrenPayload
>

export type RemoveNodesCommand = CommandEnvelope<
  'RemoveNodes',
  {
    nodeIds: string[]
  }
>

export interface AddEdgePayload {
  source: string
  target: string
  id?: string
}

export type AddEdgeCommand = CommandEnvelope<'AddEdge', AddEdgePayload>

export interface EdgeStylePatch {
  dashed?: boolean
  animated?: boolean
  color?: string
  width?: number
  type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
  arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
}

export interface UpdateEdgePatch {
  label?: string
  style?: EdgeStylePatch
  sourceHandle?: string
  targetHandle?: string
}

export type RelabelEdgeCommand = CommandEnvelope<
  'RelabelEdge',
  {
    edgeId: string
    label: string
  }
>

export type RestyleEdgeCommand = CommandEnvelope<
  'RestyleEdge',
  {
    edgeId: string
    style: EdgeStylePatch
  }
>

export type SetEdgeHandlesCommand = CommandEnvelope<
  'SetEdgeHandles',
  {
    edgeId: string
    sourceHandle: string
    targetHandle: string
  }
>

export type RemoveEdgeCommand = CommandEnvelope<
  'RemoveEdge',
  {
    edgeId: string
  }
>

export type GraphMutationCommand =
  | AddNodeCommand
  | RenameNodeCommand
  | MoveNodeCommand
  | ReparentNodeCommand
  | ChangeNodeTypeCommand
  | SetNodeDataCommand
  | CreateGroupWithChildrenCommand
  | RemoveNodesCommand
  | AddEdgeCommand
  | RelabelEdgeCommand
  | RestyleEdgeCommand
  | SetEdgeHandlesCommand
  | RemoveEdgeCommand

export type CommandRejectedReasonCode =
  | 'NOT_FOUND_NODE'
  | 'NOT_FOUND_EDGE'
  | 'DELETE_WINS_NODE_DELETED'
  | 'DELETE_WINS_EDGE_ENDPOINT_MISSING'
  | 'DELETE_WINS_EDGE_DELETED'
  | 'STALE_BASE_VERSION'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'INVARIANT_VIOLATION'
  | 'AUTHORIZATION_FAILED'
  | 'PERSISTENCE_ERROR'
  | 'UNKNOWN_ERROR'

export interface CommandAcceptedOutcome<TType extends GraphCommandType> {
  status: 'accepted'
  commandId: string
  commandType: TType
  documentVersion: number
}

export interface CommandRejectedOutcome<TType extends GraphCommandType> {
  status: 'rejected'
  commandId: string
  commandType: TType
  documentVersion: number
  reasonCode: CommandRejectedReasonCode
  error: DomainError
}

export type CommandOutcome<TType extends GraphCommandType> =
  | CommandAcceptedOutcome<TType>
  | CommandRejectedOutcome<TType>

export type AddNodeCommandOutcome = CommandOutcome<'AddNode'>
export type RenameNodeCommandOutcome = CommandOutcome<'RenameNode'>
export type MoveNodeCommandOutcome = CommandOutcome<'MoveNode'>
export type ReparentNodeCommandOutcome = CommandOutcome<'ReparentNode'>
export type ChangeNodeTypeCommandOutcome = CommandOutcome<'ChangeNodeType'>
export type SetNodeDataCommandOutcome = CommandOutcome<'SetNodeData'>
export type CreateGroupWithChildrenCommandOutcome = CommandOutcome<'CreateGroupWithChildren'>
export type RemoveNodesCommandOutcome = CommandOutcome<'RemoveNodes'>
export type AddEdgeCommandOutcome = CommandOutcome<'AddEdge'>
export type RelabelEdgeCommandOutcome = CommandOutcome<'RelabelEdge'>
export type RestyleEdgeCommandOutcome = CommandOutcome<'RestyleEdge'>
export type SetEdgeHandlesCommandOutcome = CommandOutcome<'SetEdgeHandles'>
export type RemoveEdgeCommandOutcome = CommandOutcome<'RemoveEdge'>
export type GraphCommandOutcome = CommandOutcome<GraphCommandType>

export function mapDomainErrorToReasonCode(error: DomainError): CommandRejectedReasonCode {
  if (error.type === 'not-found/node') return 'NOT_FOUND_NODE'
  if (error.type === 'not-found/edge') return 'NOT_FOUND_EDGE'

  if (error.type.startsWith('validation/')) return 'VALIDATION_FAILED'
  if (error.type.startsWith('conflict/')) return 'CONFLICT'
  if (error.type.startsWith('invariant/')) return 'INVARIANT_VIOLATION'
  if (error.type.startsWith('authorization/')) return 'AUTHORIZATION_FAILED'
  if (error.type.startsWith('persistence/')) return 'PERSISTENCE_ERROR'

  return 'UNKNOWN_ERROR'
}

export function mapDomainErrorToReasonCodeForCommand(
  commandType: GraphCommandType,
  error: DomainError
): CommandRejectedReasonCode {
  if (error.type === 'conflict/stale-base-version') {
    return 'STALE_BASE_VERSION'
  }

  if (
    (commandType === 'RenameNode' ||
      commandType === 'MoveNode' ||
      commandType === 'ReparentNode' ||
      commandType === 'ChangeNodeType' ||
      commandType === 'SetNodeData' ||
      commandType === 'CreateGroupWithChildren') &&
    error.type === 'not-found/node'
  ) {
    return 'DELETE_WINS_NODE_DELETED'
  }

  if (commandType === 'AddEdge' && error.type === 'not-found/node') {
    return 'DELETE_WINS_EDGE_ENDPOINT_MISSING'
  }

  if (
    (commandType === 'RelabelEdge' ||
      commandType === 'RestyleEdge' ||
      commandType === 'SetEdgeHandles') &&
    error.type === 'not-found/edge'
  ) {
    return 'DELETE_WINS_EDGE_DELETED'
  }

  return mapDomainErrorToReasonCode(error)
}
