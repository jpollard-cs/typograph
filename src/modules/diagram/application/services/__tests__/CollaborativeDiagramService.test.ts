import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GraphDocument } from '../../../domain/models/GraphDocument'
import { YjsGraphRepository } from '../../../infrastructure/yjs/YjsGraphRepository'
import { CollaborativeDiagramService } from '../CollaborativeDiagramService'

import type {
  AddEdgeCommand,
  AddNodeCommand,
  GraphMutationCommand,
  RemoveEdgeCommand,
  RemoveNodesCommand,
} from '../../protocol'

vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: vi.fn().mockImplementation(() => ({
    whenSynced: Promise.resolve(),
    destroy: vi.fn(),
  })),
}))

describe('CollaborativeDiagramService', () => {
  let service: CollaborativeDiagramService
  let repo: YjsGraphRepository

  beforeEach(async () => {
    const created = GraphDocument.create({ title: 'Service Test' })
    expect(created.isSuccess()).toBe(true)

    repo = new YjsGraphRepository(false)
    await repo.initialize(`service-test-${Date.now()}`)

    service = new CollaborativeDiagramService(created.getValue())
    service.connect(repo, { migrateExistingState: true })

    const added = service.addNode({
      id: 'n1',
      type: 'service',
      label: 'Node 1',
      position: { x: 0, y: 0 },
      data: { kind: 'service' },
    })
    expect(added.isSuccess()).toBe(true)
  })

  afterEach(() => {
    service.dispose()
    repo.dispose()
  })

  it('updates persisted node type when updateNode receives a type patch', () => {
    const result = service.updateNode('n1', { type: 'repo' })
    expect(result.isSuccess()).toBe(true)

    const persisted = repo.getNode('n1')
    expect(persisted?.type).toBe('repo')
    expect(persisted?.data.kind).toBe('repo')

    const viewModel = service.getNodes().find((n) => n.id === 'n1')
    expect(viewModel?.type).toBe('repo')
    expect(viewModel?.data.kind).toBe('repo')
  })

  it('respects explicit data.kind when changing type', () => {
    const result = service.updateNode('n1', {
      type: 'repo',
      data: { kind: 'custom-kind' },
    })
    expect(result.isSuccess()).toBe(true)

    const persisted = repo.getNode('n1')
    expect(persisted?.type).toBe('repo')
    expect(persisted?.data.kind).toBe('custom-kind')
  })

  describe('node use-case commands', () => {
    it('returns accepted outcome for RenameNode and updates label', () => {
      const command: GraphMutationCommand = {
        commandId: 'cmd-rename-node-accepted',
        baseVersion: service.getVersion(),
        type: 'RenameNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeId: 'n1',
          label: 'Renamed by command',
        },
      }

      const outcome = service.executeGraphCommand(command)

      expect(outcome.status).toBe('accepted')
      if (outcome.status === 'accepted') {
        expect(outcome.commandId).toBe(command.commandId)
        expect(outcome.commandType).toBe('RenameNode')
        expect(outcome.documentVersion).toBeGreaterThan(0)
      }

      const persisted = repo.getNode('n1')
      expect(persisted?.label).toBe('Renamed by command')
    })

    it('returns rejected outcome with delete-wins reason when RenameNode target is missing', () => {
      const command: GraphMutationCommand = {
        commandId: 'cmd-rename-node-rejected',
        baseVersion: service.getVersion(),
        type: 'RenameNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeId: 'missing-node',
          label: 'should-fail',
        },
      }

      const outcome = service.executeGraphCommand(command)

      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.commandId).toBe(command.commandId)
        expect(outcome.commandType).toBe('RenameNode')
        expect(outcome.reasonCode).toBe('DELETE_WINS_NODE_DELETED')
        expect(outcome.error.type).toBe('not-found/node')
      }
    })
  })

  describe('executeAddNodeCommand', () => {
    it('returns accepted outcome and adds a node', () => {
      const command: AddNodeCommand = {
        commandId: 'cmd-add-node-accepted',
        baseVersion: service.getVersion(),
        type: 'AddNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          id: 'n2',
          type: 'tool',
          label: 'Node 2',
          position: { x: 120, y: 80 },
          data: { kind: 'tool' },
        },
      }

      const outcome = service.executeAddNodeCommand(command)

      expect(outcome.status).toBe('accepted')
      if (outcome.status === 'accepted') {
        expect(outcome.commandType).toBe('AddNode')
        expect(outcome.commandId).toBe(command.commandId)
      }

      expect(repo.getNode('n2')?.label).toBe('Node 2')
    })

    it('returns rejected outcome with conflict reason for duplicate node id', () => {
      const command: AddNodeCommand = {
        commandId: 'cmd-add-node-rejected',
        baseVersion: service.getVersion(),
        type: 'AddNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          id: 'n1',
          type: 'service',
          label: 'Duplicate',
          position: { x: 10, y: 20 },
        },
      }

      const outcome = service.executeAddNodeCommand(command)

      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.commandType).toBe('AddNode')
        expect(outcome.reasonCode).toBe('CONFLICT')
        expect(outcome.error.type).toBe('conflict/node-already-exists')
      }
    })
  })

  describe('executeRemoveNodesCommand', () => {
    it('returns accepted outcome and removes nodes', () => {
      const addResult = service.addNode({
        id: 'n3',
        type: 'tool',
        label: 'Node 3',
        position: { x: 40, y: 40 },
      })
      expect(addResult.isSuccess()).toBe(true)

      const command: RemoveNodesCommand = {
        commandId: 'cmd-remove-nodes-accepted',
        baseVersion: service.getVersion(),
        type: 'RemoveNodes',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeIds: ['n3'],
        },
      }

      const outcome = service.executeRemoveNodesCommand(command)

      expect(outcome.status).toBe('accepted')
      if (outcome.status === 'accepted') {
        expect(outcome.commandType).toBe('RemoveNodes')
        expect(outcome.commandId).toBe(command.commandId)
      }

      expect(repo.getNode('n3')).toBeUndefined()
    })

    it('rejects empty node list to avoid no-op remove commands', () => {
      const command: RemoveNodesCommand = {
        commandId: 'cmd-remove-nodes-empty',
        baseVersion: service.getVersion(),
        type: 'RemoveNodes',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeIds: [],
        },
      }

      const outcome = service.executeRemoveNodesCommand(command)
      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('VALIDATION_FAILED')
        expect(outcome.error.type).toBe('validation/custom')
      }
    })
  })

  describe('executeGraphCommand', () => {
    it('dispatches to the typed command handlers', () => {
      const command: GraphMutationCommand = {
        commandId: 'cmd-graph-dispatch',
        baseVersion: service.getVersion(),
        type: 'RenameNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeId: 'n1',
          label: 'Dispatched update',
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('accepted')
      expect(repo.getNode('n1')?.label).toBe('Dispatched update')
    })

    it('dispatches AddEdge commands', () => {
      const addNodeResult = service.addNode({
        id: 'n5',
        type: 'tool',
        label: 'Node 5',
        position: { x: 260, y: 120 },
      })
      expect(addNodeResult.isSuccess()).toBe(true)

      const command: GraphMutationCommand = {
        commandId: 'cmd-graph-add-edge-dispatch',
        baseVersion: service.getVersion(),
        type: 'AddEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          source: 'n1',
          target: 'n5',
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('accepted')
      expect(
        Array.from(repo.getSnapshot().edges.values()).some(
          (edge) => edge.source === 'n1' && edge.target === 'n5'
        )
      ).toBe(true)
    })

    it('dispatches RemoveEdge commands', () => {
      const addNodeResult = service.addNode({
        id: 'n8',
        type: 'tool',
        label: 'Node 8',
        position: { x: 420, y: 260 },
      })
      expect(addNodeResult.isSuccess()).toBe(true)

      const addEdgeResult = service.addEdge('n1', 'n8', 'e-dispatch-remove')
      expect(addEdgeResult.isSuccess()).toBe(true)

      const command: GraphMutationCommand = {
        commandId: 'cmd-graph-remove-edge-dispatch',
        baseVersion: service.getVersion(),
        type: 'RemoveEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-dispatch-remove',
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('accepted')
      expect(repo.getEdge('e-dispatch-remove')).toBeUndefined()
    })

    it('dispatches node use-case commands (Rename/Move/Reparent)', () => {
      const addParentResult = service.addNode({
        id: 'group-parent',
        type: 'group',
        label: 'Group Parent',
        position: { x: 100, y: 100 },
      })
      expect(addParentResult.isSuccess()).toBe(true)

      const renameCommand: GraphMutationCommand = {
        commandId: 'cmd-graph-rename-node',
        baseVersion: service.getVersion(),
        type: 'RenameNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeId: 'n1',
          label: 'Renamed Node',
        },
      }
      const renameOutcome = service.executeGraphCommand(renameCommand)
      expect(renameOutcome.status).toBe('accepted')
      expect(repo.getNode('n1')?.label).toBe('Renamed Node')

      const moveCommand: GraphMutationCommand = {
        commandId: 'cmd-graph-move-node',
        baseVersion: service.getVersion(),
        type: 'MoveNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeId: 'n1',
          position: { x: 42, y: 84 },
        },
      }
      const moveOutcome = service.executeGraphCommand(moveCommand)
      expect(moveOutcome.status).toBe('accepted')
      expect(repo.getNode('n1')?.position).toEqual({ x: 42, y: 84 })

      const reparentCommand: GraphMutationCommand = {
        commandId: 'cmd-graph-reparent-node',
        baseVersion: service.getVersion(),
        type: 'ReparentNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          nodeId: 'n1',
          parentId: 'group-parent',
          position: { x: 10, y: 20 },
        },
      }
      const reparentOutcome = service.executeGraphCommand(reparentCommand)
      expect(reparentOutcome.status).toBe('accepted')
      expect(repo.getNode('n1')?.parentId).toBe('group-parent')
      expect(repo.getNode('n1')?.position).toEqual({ x: 10, y: 20 })
    })

    it('dispatches CreateGroupWithChildren as an explicit atomic command', () => {
      const addSecondChildResult = service.addNode({
        id: 'n-group-child',
        type: 'tool',
        label: 'Group Child',
        position: { x: 120, y: 40 },
      })
      expect(addSecondChildResult.isSuccess()).toBe(true)

      const command: GraphMutationCommand = {
        commandId: 'cmd-graph-create-group-with-children',
        baseVersion: service.getVersion(),
        type: 'CreateGroupWithChildren',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          groupProps: {
            id: 'group-explicit-command',
            type: 'group',
            label: 'Explicit Group',
            position: { x: -20, y: -30 },
            data: {
              width: 220,
              height: 180,
            },
          },
          childUpdates: [
            { nodeId: 'n1', position: { x: 40, y: 50 } },
            { nodeId: 'n-group-child', position: { x: 90, y: 60 } },
          ],
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('accepted')
      expect(repo.getNode('group-explicit-command')).toBeDefined()
      expect(repo.getNode('n1')?.parentId).toBe('group-explicit-command')
      expect(repo.getNode('n-group-child')?.parentId).toBe('group-explicit-command')
    })

    it('rejects CreateGroupWithChildren with empty child updates', () => {
      const command: GraphMutationCommand = {
        commandId: 'cmd-graph-create-group-empty-children',
        baseVersion: service.getVersion(),
        type: 'CreateGroupWithChildren',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          groupProps: {
            id: 'group-empty-children',
            type: 'group',
            label: 'Should Reject',
            position: { x: 0, y: 0 },
          },
          childUpdates: [],
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('VALIDATION_FAILED')
        expect(outcome.error.type).toBe('validation/custom')
      }
      expect(repo.getNode('group-empty-children')).toBeUndefined()
    })

    it('dispatches edge use-case commands (Relabel/Restyle/SetEdgeHandles)', () => {
      const addTargetResult = service.addNode({
        id: 'n-edge-use-case',
        type: 'tool',
        label: 'Edge Use Case Target',
        position: { x: 280, y: 160 },
      })
      expect(addTargetResult.isSuccess()).toBe(true)

      const addEdgeResult = service.addEdge('n1', 'n-edge-use-case', 'e-use-case')
      expect(addEdgeResult.isSuccess()).toBe(true)

      const relabelCommand: GraphMutationCommand = {
        commandId: 'cmd-graph-relabel-edge',
        baseVersion: service.getVersion(),
        type: 'RelabelEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-use-case',
          label: 'Relabeled Edge',
        },
      }
      const relabelOutcome = service.executeGraphCommand(relabelCommand)
      expect(relabelOutcome.status).toBe('accepted')
      expect(repo.getEdge('e-use-case')?.label).toBe('Relabeled Edge')

      const restyleCommand: GraphMutationCommand = {
        commandId: 'cmd-graph-restyle-edge',
        baseVersion: service.getVersion(),
        type: 'RestyleEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-use-case',
          style: { color: '#123456', width: 2 },
        },
      }
      const restyleOutcome = service.executeGraphCommand(restyleCommand)
      expect(restyleOutcome.status).toBe('accepted')
      expect(repo.getEdge('e-use-case')?.style?.color).toBe('#123456')

      const setHandlesCommand: GraphMutationCommand = {
        commandId: 'cmd-graph-set-edge-handles',
        baseVersion: service.getVersion(),
        type: 'SetEdgeHandles',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-use-case',
          sourceHandle: 'right',
          targetHandle: 'left',
        },
      }
      const setHandlesOutcome = service.executeGraphCommand(setHandlesCommand)
      expect(setHandlesOutcome.status).toBe('accepted')
      expect(repo.getEdge('e-use-case')?.sourceHandle).toBe('right')
      expect(repo.getEdge('e-use-case')?.targetHandle).toBe('left')
    })

    it('rejects RestyleEdge commands with empty style patches', () => {
      const addTargetResult = service.addNode({
        id: 'n-edge-style-empty',
        type: 'tool',
        label: 'Edge Style Empty Target',
        position: { x: 320, y: 180 },
      })
      expect(addTargetResult.isSuccess()).toBe(true)

      const addEdgeResult = service.addEdge('n1', 'n-edge-style-empty', 'e-style-empty')
      expect(addEdgeResult.isSuccess()).toBe(true)

      const command: GraphMutationCommand = {
        commandId: 'cmd-graph-restyle-edge-empty',
        baseVersion: service.getVersion(),
        type: 'RestyleEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-style-empty',
          style: {},
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('VALIDATION_FAILED')
        expect(outcome.error.type).toBe('validation/custom')
      }
    })

    it('persists edge handles and rendered path type with a layout', () => {
      const addTargetResult = service.addNode({
        id: 'n-layout-target',
        type: 'tool',
        label: 'Layout Target',
        position: { x: 280, y: 160 },
      })
      expect(addTargetResult.isSuccess()).toBe(true)
      expect(service.addEdge('n1', 'n-layout-target', 'e-layout').isSuccess()).toBe(true)

      const result = service.applyLayout(
        [
          { nodeId: 'n1', x: 10, y: 20 },
          { nodeId: 'n-layout-target', x: 300, y: 20 },
        ],
        {
          'e-layout': {
            pathType: 'bezier',
            sourceHandle: 'source-right',
            targetHandle: 'target-left',
          },
        }
      )

      expect(result.isSuccess()).toBe(true)
      expect(repo.getEdge('e-layout')).toMatchObject({
        sourceHandle: 'source-right',
        style: { type: 'bezier' },
        targetHandle: 'target-left',
      })
      expect(service.getEdges().find(({ id }) => id === 'e-layout')?.style?.type).toBe('bezier')
    })

    it('rejects stale baseVersion commands deterministically', () => {
      const currentVersion = service.getVersion()
      expect(currentVersion).toBeGreaterThan(0)

      const command: GraphMutationCommand = {
        commandId: 'cmd-stale-base-version',
        baseVersion: currentVersion - 1,
        type: 'AddNode',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          id: 'n-stale',
          type: 'tool',
          label: 'Stale Node',
          position: { x: 500, y: 500 },
        },
      }

      const outcome = service.executeGraphCommand(command)

      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('STALE_BASE_VERSION')
        expect(outcome.error.type).toBe('conflict/stale-base-version')
      }

      expect(repo.getNode('n-stale')).toBeUndefined()
    })
  })

  describe('executeAddEdgeCommand', () => {
    it('returns accepted outcome and adds an edge', () => {
      const addNodeResult = service.addNode({
        id: 'n4',
        type: 'tool',
        label: 'Node 4',
        position: { x: 200, y: 200 },
      })
      expect(addNodeResult.isSuccess()).toBe(true)

      const command: AddEdgeCommand = {
        commandId: 'cmd-add-edge-accepted',
        baseVersion: service.getVersion(),
        type: 'AddEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          source: 'n1',
          target: 'n4',
        },
      }

      const outcome = service.executeAddEdgeCommand(command)
      expect(outcome.status).toBe('accepted')
      expect(
        Array.from(repo.getSnapshot().edges.values()).some(
          (edge) => edge.source === 'n1' && edge.target === 'n4'
        )
      ).toBe(true)
    })

    it('returns delete-wins reason code when endpoint is missing', () => {
      const command: AddEdgeCommand = {
        commandId: 'cmd-add-edge-rejected',
        baseVersion: service.getVersion(),
        type: 'AddEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          source: 'n1',
          target: 'missing-node',
        },
      }

      const outcome = service.executeAddEdgeCommand(command)
      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('DELETE_WINS_EDGE_ENDPOINT_MISSING')
        expect(outcome.error.type).toBe('not-found/node')
      }
    })
  })

  describe('edge use-case commands', () => {
    it('returns accepted outcome and relabels an edge', () => {
      const addNodeResult = service.addNode({
        id: 'n6',
        type: 'tool',
        label: 'Node 6',
        position: { x: 300, y: 180 },
      })
      expect(addNodeResult.isSuccess()).toBe(true)

      const addEdgeResult = service.addEdge('n1', 'n6', 'e-update')
      expect(addEdgeResult.isSuccess()).toBe(true)

      const command: GraphMutationCommand = {
        commandId: 'cmd-relabel-edge-accepted',
        baseVersion: service.getVersion(),
        type: 'RelabelEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-update',
          label: 'Updated edge label',
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('accepted')
      expect(repo.getEdge('e-update')?.label).toBe('Updated edge label')
    })

    it('returns rejected outcome when relabel target edge is missing', () => {
      const command: GraphMutationCommand = {
        commandId: 'cmd-relabel-edge-rejected',
        baseVersion: service.getVersion(),
        type: 'RelabelEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'missing-edge',
          label: 'no-op',
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('DELETE_WINS_EDGE_DELETED')
        expect(outcome.error.type).toBe('not-found/edge')
      }
    })

    it('rejects RestyleEdge command with empty style patch', () => {
      const addNodeResult = service.addNode({
        id: 'n6-empty',
        type: 'tool',
        label: 'Node 6 Empty',
        position: { x: 310, y: 190 },
      })
      expect(addNodeResult.isSuccess()).toBe(true)

      const addEdgeResult = service.addEdge('n1', 'n6-empty', 'e-update-empty')
      expect(addEdgeResult.isSuccess()).toBe(true)

      const command: GraphMutationCommand = {
        commandId: 'cmd-restyle-edge-empty-patch',
        baseVersion: service.getVersion(),
        type: 'RestyleEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-update-empty',
          style: {},
        },
      }

      const outcome = service.executeGraphCommand(command)
      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('VALIDATION_FAILED')
        expect(outcome.error.type).toBe('validation/custom')
      }
    })
  })

  describe('executeRemoveEdgeCommand', () => {
    it('returns accepted outcome and removes an edge', () => {
      const addNodeResult = service.addNode({
        id: 'n7',
        type: 'tool',
        label: 'Node 7',
        position: { x: 360, y: 220 },
      })
      expect(addNodeResult.isSuccess()).toBe(true)

      const addEdgeResult = service.addEdge('n1', 'n7', 'e-remove')
      expect(addEdgeResult.isSuccess()).toBe(true)

      const command: RemoveEdgeCommand = {
        commandId: 'cmd-remove-edge-accepted',
        baseVersion: service.getVersion(),
        type: 'RemoveEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'e-remove',
        },
      }

      const outcome = service.executeRemoveEdgeCommand(command)
      expect(outcome.status).toBe('accepted')
      expect(repo.getEdge('e-remove')).toBeUndefined()
    })

    it('returns rejected outcome when edge is missing', () => {
      const command: RemoveEdgeCommand = {
        commandId: 'cmd-remove-edge-rejected',
        baseVersion: service.getVersion(),
        type: 'RemoveEdge',
        actorId: 'test-user',
        createdAt: '2026-02-16T00:00:00.000Z',
        payload: {
          edgeId: 'missing-edge',
        },
      }

      const outcome = service.executeRemoveEdgeCommand(command)
      expect(outcome.status).toBe('rejected')
      if (outcome.status === 'rejected') {
        expect(outcome.reasonCode).toBe('NOT_FOUND_EDGE')
        expect(outcome.error.type).toBe('not-found/edge')
      }
    })
  })
})

describe('CollaborativeDiagramService v1 delete-wins matrix', () => {
  let serviceA: CollaborativeDiagramService
  let serviceB: CollaborativeDiagramService
  let sharedRepo: YjsGraphRepository

  beforeEach(async () => {
    const docA = GraphDocument.create({ title: 'Matrix A' })
    const docB = GraphDocument.create({ title: 'Matrix B' })
    expect(docA.isSuccess()).toBe(true)
    expect(docB.isSuccess()).toBe(true)

    sharedRepo = new YjsGraphRepository(false)
    await sharedRepo.initialize(`matrix-test-${Date.now()}`)

    serviceA = new CollaborativeDiagramService(docA.getValue())
    serviceB = new CollaborativeDiagramService(docB.getValue())

    serviceA.connect(sharedRepo, { migrateExistingState: true })
    serviceB.connect(sharedRepo)
  })

  afterEach(() => {
    serviceA.dispose()
    serviceB.dispose()
    sharedRepo.dispose()
  })

  it('DeleteNode(A) vs RenameNode(A) resolves as delete-wins', () => {
    const addNodeResult = serviceA.addNode({
      id: 'matrix-node-a',
      type: 'service',
      label: 'Node A',
      position: { x: 0, y: 0 },
    })
    expect(addNodeResult.isSuccess()).toBe(true)

    const deleteCommand: RemoveNodesCommand = {
      commandId: 'matrix-delete-node',
      baseVersion: serviceA.getVersion(),
      type: 'RemoveNodes',
      actorId: 'actor-a',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        nodeIds: ['matrix-node-a'],
      },
    }
    const deleteOutcome = serviceA.executeRemoveNodesCommand(deleteCommand)
    expect(deleteOutcome.status).toBe('accepted')

    const updateCommand: GraphMutationCommand = {
      commandId: 'matrix-update-node-after-delete',
      baseVersion: serviceB.getVersion(),
      type: 'RenameNode',
      actorId: 'actor-b',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        nodeId: 'matrix-node-a',
        label: 'Should reject',
      },
    }
    const updateOutcome = serviceB.executeGraphCommand(updateCommand)

    expect(updateOutcome.status).toBe('rejected')
    if (updateOutcome.status === 'rejected') {
      expect(updateOutcome.reasonCode).toBe('DELETE_WINS_NODE_DELETED')
    }
  })

  it('DeleteNode(A) vs AddEdge(B->A) resolves as delete-wins', () => {
    const addSourceResult = serviceA.addNode({
      id: 'matrix-source',
      type: 'service',
      label: 'Source',
      position: { x: 0, y: 0 },
    })
    const addTargetResult = serviceA.addNode({
      id: 'matrix-target',
      type: 'service',
      label: 'Target',
      position: { x: 100, y: 0 },
    })
    expect(addSourceResult.isSuccess()).toBe(true)
    expect(addTargetResult.isSuccess()).toBe(true)

    const deleteCommand: RemoveNodesCommand = {
      commandId: 'matrix-delete-target',
      baseVersion: serviceA.getVersion(),
      type: 'RemoveNodes',
      actorId: 'actor-a',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        nodeIds: ['matrix-target'],
      },
    }
    const deleteOutcome = serviceA.executeRemoveNodesCommand(deleteCommand)
    expect(deleteOutcome.status).toBe('accepted')

    const addEdgeCommand: AddEdgeCommand = {
      commandId: 'matrix-add-edge-after-delete',
      baseVersion: serviceB.getVersion(),
      type: 'AddEdge',
      actorId: 'actor-b',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        source: 'matrix-source',
        target: 'matrix-target',
      },
    }
    const addEdgeOutcome = serviceB.executeAddEdgeCommand(addEdgeCommand)

    expect(addEdgeOutcome.status).toBe('rejected')
    if (addEdgeOutcome.status === 'rejected') {
      expect(addEdgeOutcome.reasonCode).toBe('DELETE_WINS_EDGE_ENDPOINT_MISSING')
    }
  })

  it('DeleteEdge(E) vs RelabelEdge(E) resolves as delete-wins', () => {
    const addSourceResult = serviceA.addNode({
      id: 'matrix-edge-source',
      type: 'service',
      label: 'Edge Source',
      position: { x: 0, y: 0 },
    })
    const addTargetResult = serviceA.addNode({
      id: 'matrix-edge-target',
      type: 'service',
      label: 'Edge Target',
      position: { x: 100, y: 0 },
    })
    expect(addSourceResult.isSuccess()).toBe(true)
    expect(addTargetResult.isSuccess()).toBe(true)

    const addEdgeResult = serviceA.addEdge(
      'matrix-edge-source',
      'matrix-edge-target',
      'matrix-edge'
    )
    expect(addEdgeResult.isSuccess()).toBe(true)

    const deleteEdgeCommand: RemoveEdgeCommand = {
      commandId: 'matrix-delete-edge',
      baseVersion: serviceA.getVersion(),
      type: 'RemoveEdge',
      actorId: 'actor-a',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        edgeId: 'matrix-edge',
      },
    }
    const deleteEdgeOutcome = serviceA.executeRemoveEdgeCommand(deleteEdgeCommand)
    expect(deleteEdgeOutcome.status).toBe('accepted')

    const updateEdgeCommand: GraphMutationCommand = {
      commandId: 'matrix-update-edge-after-delete',
      baseVersion: serviceB.getVersion(),
      type: 'RelabelEdge',
      actorId: 'actor-b',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        edgeId: 'matrix-edge',
        label: 'Should reject',
      },
    }
    const updateEdgeOutcome = serviceB.executeGraphCommand(updateEdgeCommand)

    expect(updateEdgeOutcome.status).toBe('rejected')
    if (updateEdgeOutcome.status === 'rejected') {
      expect(updateEdgeOutcome.reasonCode).toBe('DELETE_WINS_EDGE_DELETED')
    }
  })

  it('RenameNode(A) vs SetNodeData(A) merges both updates', () => {
    const addNodeResult = serviceA.addNode({
      id: 'matrix-merge-node',
      type: 'service',
      label: 'Initial Label',
      position: { x: 0, y: 0 },
      data: { description: 'Initial Description', kind: 'service' },
    })
    expect(addNodeResult.isSuccess()).toBe(true)

    const updateLabelCommand: GraphMutationCommand = {
      commandId: 'matrix-update-label',
      baseVersion: serviceA.getVersion(),
      type: 'RenameNode',
      actorId: 'actor-a',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        nodeId: 'matrix-merge-node',
        label: 'Label From A',
      },
    }

    const updateDescriptionCommand: GraphMutationCommand = {
      commandId: 'matrix-update-description',
      baseVersion: serviceB.getVersion(),
      type: 'SetNodeData',
      actorId: 'actor-b',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        nodeId: 'matrix-merge-node',
        data: { description: 'Description From B' },
      },
    }

    const firstOutcome = serviceA.executeGraphCommand(updateLabelCommand)
    const secondOutcome = serviceB.executeGraphCommand(updateDescriptionCommand)
    expect(firstOutcome.status).toBe('accepted')
    expect(secondOutcome.status).toBe('accepted')

    const persisted = sharedRepo.getNode('matrix-merge-node')
    expect(persisted?.label).toBe('Label From A')
    expect((persisted?.data as { description?: string })?.description).toBe('Description From B')
  })

  it('RenameNode(A) vs RenameNode(A) applies last accepted command', () => {
    const addNodeResult = serviceA.addNode({
      id: 'matrix-lww-node',
      type: 'service',
      label: 'Initial',
      position: { x: 0, y: 0 },
    })
    expect(addNodeResult.isSuccess()).toBe(true)

    const firstCommand: GraphMutationCommand = {
      commandId: 'matrix-lww-first',
      baseVersion: serviceA.getVersion(),
      type: 'RenameNode',
      actorId: 'actor-a',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        nodeId: 'matrix-lww-node',
        label: 'First Accepted Label',
      },
    }
    const secondCommand: GraphMutationCommand = {
      commandId: 'matrix-lww-second',
      baseVersion: serviceB.getVersion(),
      type: 'RenameNode',
      actorId: 'actor-b',
      createdAt: '2026-02-16T00:00:00.000Z',
      payload: {
        nodeId: 'matrix-lww-node',
        label: 'Second Accepted Label',
      },
    }

    const firstOutcome = serviceA.executeGraphCommand(firstCommand)
    const secondOutcome = serviceB.executeGraphCommand(secondCommand)
    expect(firstOutcome.status).toBe('accepted')
    expect(secondOutcome.status).toBe('accepted')

    const persisted = sharedRepo.getNode('matrix-lww-node')
    expect(persisted?.label).toBe('Second Accepted Label')
  })
})
