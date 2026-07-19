import { compareUtf16, formatDocumentPath, type DocumentPath } from './path'

import type { TTypographDocument } from '../../../core/document'
import type { TGraphState } from '../../../core/graphSchema'

export const MAX_MERGE_ENTITIES = 100_000

export interface DocumentIntegrityViolation {
  readonly code:
    | 'containment-cycle'
    | 'duplicate-edge-id'
    | 'duplicate-node-id'
    | 'duplicate-node-type'
    | 'edge-source-not-found'
    | 'edge-target-not-found'
    | 'entity-id-empty'
    | 'entity-limit-exceeded'
    | 'forbidden-cycle'
    | 'max-nesting-depth-exceeded'
    | 'parent-not-found'
  readonly message: string
  readonly path: string
}

interface GraphScope {
  readonly path: DocumentPath
  readonly state: TGraphState
}

function graphScopes(document: TTypographDocument): GraphScope[] {
  const scopes: GraphScope[] = [{ path: ['snapshot'], state: document.snapshot }]
  Object.entries(document.templates ?? {})
    .sort(([left], [right]) => compareUtf16(left, right))
    .forEach(([name, state]) => scopes.push({ path: ['templates', name], state }))
  return scopes
}

function duplicateIds(
  values: ReadonlyArray<{ id: string }>,
  code: 'duplicate-edge-id' | 'duplicate-node-id',
  path: DocumentPath,
  noun: 'edge' | 'node'
): DocumentIntegrityViolation[] {
  const seen = new Set<string>()
  const reported = new Set<string>()
  const violations: DocumentIntegrityViolation[] = []

  values.forEach((value) => {
    if (value.id.length === 0) {
      violations.push({
        code: 'entity-id-empty',
        message: `${noun === 'node' ? 'Node' : 'Edge'} IDs must not be empty`,
        path: formatDocumentPath([...path, `${noun}s`]),
      })
      return
    }
    if (seen.has(value.id) && !reported.has(value.id)) {
      reported.add(value.id)
      violations.push({
        code,
        message: `Duplicate ${noun} ID '${value.id}'`,
        path: formatDocumentPath([...path, `${noun}s`, value.id]),
      })
    }
    seen.add(value.id)
  })

  return violations
}

function containmentViolations(
  scope: GraphScope,
  maxDepth: number | undefined
): DocumentIntegrityViolation[] {
  const nodes = new Map(scope.state.nodes.map((node) => [node.id, node]))
  const violations: DocumentIntegrityViolation[] = []
  const depths = new Map<string, number | null>()

  for (const node of [...nodes.values()].sort((left, right) => compareUtf16(left.id, right.id))) {
    if (node.parentId !== undefined && !nodes.has(node.parentId)) {
      violations.push({
        code: 'parent-not-found',
        message: `Node '${node.id}' references missing parent '${node.parentId}'`,
        path: formatDocumentPath([...scope.path, 'nodes', node.id, 'parentId']),
      })
    }
  }

  for (const startId of [...nodes.keys()].sort()) {
    if (depths.has(startId)) continue

    const chain: string[] = []
    const indexes = new Map<string, number>()
    let currentId: string | undefined = startId
    let inheritedDepth: number | null = -1

    while (currentId !== undefined && nodes.has(currentId)) {
      if (depths.has(currentId)) {
        inheritedDepth = depths.get(currentId) ?? null
        break
      }

      const cycleIndex = indexes.get(currentId)
      if (cycleIndex !== undefined) {
        const cycle = chain.slice(cycleIndex)
        violations.push({
          code: 'containment-cycle',
          message: `Containment cycle detected: ${[...cycle, currentId].join(' -> ')}`,
          path: formatDocumentPath([...scope.path, 'nodes', currentId, 'parentId']),
        })
        cycle.forEach((nodeId) => depths.set(nodeId, null))
        chain.length = cycleIndex
        inheritedDepth = null
        break
      }

      indexes.set(currentId, chain.length)
      chain.push(currentId)
      currentId = nodes.get(currentId)?.parentId
    }

    for (let index = chain.length - 1; index >= 0; index -= 1) {
      const nodeId = chain[index]
      if (inheritedDepth === null) {
        depths.set(nodeId, null)
      } else {
        inheritedDepth += 1
        depths.set(nodeId, inheritedDepth)
      }
    }
  }

  if (maxDepth === undefined) return violations
  for (const nodeId of [...nodes.keys()].sort()) {
    const depth = depths.get(nodeId)
    if (depth !== null && depth !== undefined && depth > maxDepth) {
      violations.push({
        code: 'max-nesting-depth-exceeded',
        message: `Node '${nodeId}' has nesting depth ${depth}; maximum is ${maxDepth}`,
        path: formatDocumentPath([...scope.path, 'nodes', nodeId, 'parentId']),
      })
    }
  }

  return violations
}

function edgeReferenceViolations(scope: GraphScope): DocumentIntegrityViolation[] {
  const nodeIds = new Set(scope.state.nodes.map((node) => node.id))
  const violations: DocumentIntegrityViolation[] = []

  for (const edge of [...scope.state.edges].sort((left, right) =>
    compareUtf16(left.id, right.id)
  )) {
    if (!nodeIds.has(edge.source)) {
      violations.push({
        code: 'edge-source-not-found',
        message: `Edge '${edge.id}' references missing source node '${edge.source}'`,
        path: formatDocumentPath([...scope.path, 'edges', edge.id, 'source']),
      })
    }
    if (!nodeIds.has(edge.target)) {
      violations.push({
        code: 'edge-target-not-found',
        message: `Edge '${edge.id}' references missing target node '${edge.target}'`,
        path: formatDocumentPath([...scope.path, 'edges', edge.id, 'target']),
      })
    }
  }

  return violations
}

function directedAdjacency(scope: GraphScope): Map<string, string[]> {
  const adjacency = new Map(scope.state.nodes.map((node) => [node.id, [] as string[]]))

  for (const edge of scope.state.edges) {
    const direction = edge.style?.arrowDirection ?? 'to-target'
    if (direction === 'to-target' || direction === 'both') {
      adjacency.get(edge.source)?.push(edge.target)
    }
    if (direction === 'to-source' || direction === 'both') {
      adjacency.get(edge.target)?.push(edge.source)
    }
  }
  adjacency.forEach((neighbors) => neighbors.sort())
  return adjacency
}

function forbiddenCycleViolations(scope: GraphScope): DocumentIntegrityViolation[] {
  const adjacency = directedAdjacency(scope)
  const visited = new Set<string>()
  const cycles: string[][] = []
  const reportedCycles = new Set<string>()

  interface Frame {
    readonly nodeId: string
    readonly targets: readonly string[]
    nextTarget: number
  }

  for (const startId of [...adjacency.keys()].sort()) {
    if (visited.has(startId)) continue
    const path: string[] = [startId]
    const pathIndexes = new Map<string, number>([[startId, 0]])
    const stack: Frame[] = [
      { nextTarget: 0, nodeId: startId, targets: adjacency.get(startId) ?? [] },
    ]
    visited.add(startId)

    while (stack.length > 0 && cycles.length < 5) {
      const frame = stack[stack.length - 1]
      if (frame.nextTarget >= frame.targets.length) {
        stack.pop()
        pathIndexes.delete(frame.nodeId)
        path.pop()
        continue
      }

      const target = frame.targets[frame.nextTarget]
      frame.nextTarget += 1
      if (!adjacency.has(target)) continue

      const cycleIndex = pathIndexes.get(target)
      if (cycleIndex !== undefined) {
        const cycle = [...path.slice(cycleIndex), target]
        const cycleKey = [...new Set(cycle)].sort().join('\u0000')
        if (!reportedCycles.has(cycleKey)) {
          reportedCycles.add(cycleKey)
          cycles.push(cycle)
        }
        continue
      }

      if (visited.has(target)) continue
      visited.add(target)
      pathIndexes.set(target, path.length)
      path.push(target)
      stack.push({ nextTarget: 0, nodeId: target, targets: adjacency.get(target) ?? [] })
    }

    if (cycles.length >= 5) break
  }

  return cycles.map((cycle) => ({
    code: 'forbidden-cycle' as const,
    message: `Graph constraints forbid cycle: ${cycle.join(' -> ')}`,
    path: formatDocumentPath([...scope.path, 'nodes', cycle[0]]),
  }))
}

export function validateDocumentIntegrity(
  document: TTypographDocument
): DocumentIntegrityViolation[] {
  const scopes = graphScopes(document)
  const constraints = document.configuration.constraints
  const violations: DocumentIntegrityViolation[] = []
  const entityCount =
    scopes.reduce(
      (count, scope) => count + scope.state.nodes.length + scope.state.edges.length,
      0
    ) +
    (document.configuration.nodeTypes?.length ?? 0) +
    (document.typeDependencies?.length ?? 0)

  if (entityCount > MAX_MERGE_ENTITIES) {
    return [
      {
        code: 'entity-limit-exceeded',
        message: `Document contains ${entityCount} keyed entities; maximum is ${MAX_MERGE_ENTITIES}`,
        path: formatDocumentPath([]),
      },
    ]
  }

  for (const scope of scopes) {
    violations.push(
      ...duplicateIds(scope.state.nodes, 'duplicate-node-id', scope.path, 'node'),
      ...duplicateIds(scope.state.edges, 'duplicate-edge-id', scope.path, 'edge'),
      ...containmentViolations(scope, constraints?.maxNestingDepth),
      ...edgeReferenceViolations(scope)
    )
    if (constraints?.allowCycles === false) {
      violations.push(...forbiddenCycleViolations(scope))
    }
  }

  const seenNodeTypes = new Set<string>()
  const reportedNodeTypes = new Set<string>()
  for (const definition of document.configuration.nodeTypes ?? []) {
    if (seenNodeTypes.has(definition.type) && !reportedNodeTypes.has(definition.type)) {
      reportedNodeTypes.add(definition.type)
      violations.push({
        code: 'duplicate-node-type',
        message: `Duplicate node type '${definition.type}'`,
        path: formatDocumentPath(['configuration', 'nodeTypes', definition.type]),
      })
    }
    seenNodeTypes.add(definition.type)
  }

  return violations.sort((left, right) =>
    left.path === right.path
      ? compareUtf16(left.code, right.code)
      : compareUtf16(left.path, right.path)
  )
}
