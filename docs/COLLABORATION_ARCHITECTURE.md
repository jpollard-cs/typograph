# Collaboration Architecture

This document reflects the collaboration runtime as implemented on 2026-02-16 and the remaining evolution work for conflict handling, offline workflows, and extensibility.

Related execution plan: `docs/COLLABORATION_USE_CASE_COMMAND_MIGRATION_PLAN_2026-02-17.md`

## Current Runtime Architecture

```mermaid
flowchart TB
    UI[React UI + Hooks]
    UGD[useGraphDocument]
    CP[graphCommandProtocol]
    CDS[CollaborativeDiagramService]
    GD[GraphDocument domain model]
    REPO[IGraphStateRepository]
    YJS[YjsGraphRepository]
    IDB[(IndexedDB)]

    UI --> UGD
    UGD --> CP
    CP --> CDS
    UGD --> CDS
    CDS --> GD
    CDS --> REPO
    REPO -.implementation.-> YJS
    YJS --> IDB
```

### Boot and document selection

`useGraphDocument` is the app entry point for collaborative state.

- Resolves `doc` from URL (default: `typograph-main`).
- Initializes `YjsGraphRepository` for that document ID.
- Loads existing snapshot if present; otherwise seeds from either:
  - `getDemoReferenceDocWithLayout()` when demo seed mode is enabled, or
  - `getDefaultDocWithLayout()` for an empty baseline.
- Creates `CollaborativeDiagramService` and connects it to the repository.

### Command and sync orchestration

`CollaborativeDiagramService` is the primary application-layer coordinator.

- Executes typed graph mutation commands (`AddNode`, `RenameNode`, `MoveNode`, `ReparentNode`, `ChangeNodeType`, `SetNodeData`, `CreateGroupWithChildren`, `RemoveNodes`, `AddEdge`, `RelabelEdge`, `RestyleEdge`, `SetEdgeHandles`, `RemoveEdge`) with explicit `accepted/rejected` outcomes.
- Enforces strict `baseVersion` matching for command execution (`STALE_BASE_VERSION` rejection on mismatch).
- Applies non-command operations (`moveNode`, layout/grouping helpers) through existing service methods.
- Persists to repository and records domain events.
- Subscribes to repository changes and rehydrates the domain model from repository snapshots.
- Emits domain events for plugin and audit surfaces.

`GraphDocument` remains the core domain model. It still includes repository integration methods for compatibility, but the production UI path goes through `CollaborativeDiagramService`.

### Command entrypoint coverage

`useGraphDocument` routes node/edge mutations through explicit command mapping and `executeGraphCommand(...)`.

- Covered by command protocol: explicit add/remove/use-case node commands and explicit add/remove/use-case edge commands.
- Unsupported patch-shape combinations are rejected at the hook boundary instead of falling back to generic patch commands.
- UI handler boundaries are now primarily intent-based (for example drag/group/layout/node/sync hooks call `moveNode`, `reparentNode`, `setNodeData`, `relabelEdge`, `restyleEdge` explicitly).
- Still direct service calls: `batchUpdateNodes`, `applyLayout`.
- Remaining compatibility surface: patch-style adapters kept for `RightPanel` mutation handlers (`updateNode` / `updateEdge`) until that UI path is migrated.

## Repository Model (Current)

`YjsGraphRepository` stores:

- `nodes`: `Y.Map<TGraphNode>`
- `edges`: `Y.Map<TGraphEdge>`
- `events`: `Y.Array<GraphDomainEvent>`
- `meta`: `Y.Map` for title/theme/config/version

Undo/redo uses `Y.UndoManager` with local-origin tracking and batch boundaries.

## Conflict Behavior (Current)

Current behavior combines command-level deterministic rejections with CRDT object-level convergence:

- Delete-wins rows for explicit node/edge use-case commands are represented with explicit reason codes.
- Stale command versions are rejected deterministically (`STALE_BASE_VERSION`).
- Concurrent edits to different node IDs or edge IDs merge well via Yjs.
- Concurrent edits to the same node/edge map key still operate at whole-object granularity.

Field-level CRDT text structures remain an important hardening follow-up.

## Persistence and Export

- IndexedDB (`y-indexeddb`) is the local durable store.
- Repository metadata writes are explicitly flushed to reduce stale metadata races.
- The repository supports JSON and binary export/import APIs for portability.
- The repository now also supports semantic ledger export/import (`metadata + events`).

## Implemented Hybrid Increments

1. Command protocol module with typed envelopes and typed outcomes for explicit node/edge use-case mutations.
2. Reason code mapping for delete-wins rows plus stale base-version rejection.
3. Service-level command dispatcher with deterministic command validation and stale base-version rejection.
4. Semantic ledger export/import contract at repository interface and Yjs implementation.
5. Concurrency tests for the v1 delete-wins matrix rows and field merge behavior.

## Remaining Evolution

### 1. Complete hybrid ledger + CRDT projection separation

Remaining work:

- Track ledger status lifecycle (`accepted/rejected/confirmed`) instead of events-only export/import.
- Add tooling flows that consume the semantic ledger as a first-class input.
- Keep CRDT projection wiring stable while ledger becomes canonical for intent.

```mermaid
flowchart LR
    CMD[Semantic Commands]
    LEDGER[Canonical Event Ledger]
    PROJ[CRDT Projection]
    CLIENTS[Connected Clients]
    SNAP[(Snapshots / Storage)]

    CMD --> LEDGER
    LEDGER --> PROJ
    PROJ --> CLIENTS
    PROJ --> SNAP
```

### 2. Atomic collaborative operations

Define first-class atomic operations for multi-entity workflows, for example:

- `createGroupWithChildren`
- `reparentNodes`
- `applyLayoutBatch`

These should execute as semantic command units with deterministic overlap rejection, not ad-hoc partial mutations.

### 3. Network provider layer

Current runtime is local-first with IndexedDB. Next step is a provider abstraction for:

- hosted real-time sync service,
- optional self-hosted transport,
- presence/awareness and shared cursors.

This keeps collaboration transport separate from domain semantics.

### 4. Offline and source-control workflow support

For independent developers and low-connectivity teams:

- keep portable exports/imports,
- provide deterministic merge tooling based on semantic events/ops,
- provide conflict reports that point to node/edge intent conflicts instead of raw object diffs.

## Extensibility Roadmap (Discussed)

### Badge plugins and node state hooks

Future plugin surface should allow:

- custom badge rendering per node,
- reacting to node state transitions,
- custom node-level controls (for example: status dropdowns),
- mapping state to visual signals (badges/colors/icons) in a portable plugin package.

### Remote/reference semantics

Remote graph linkage should remain orthogonal to semantic node type.

- semantic type stays business-oriented (`Service`, `Repository`, etc.),
- remote reference metadata controls linked-graph behavior,
- plugin and CLI APIs can reason about both independently.

### Type packs and distribution

Node type collections (including nested packs) should be installable as plugins, similar to themes, with CLI support for bundle/import/export workflows.

### Hosted review features (comments/versioned review)

Planned delivery model:

- Keep OSS core focused on graph/document collaboration primitives.
- Model comments/review as a separate bounded context and aggregate set (not inside `GraphDocument` aggregate state).
- Expose stable extension ports in core (`AnnotationProvider` / `ReviewProvider`) with capability flags (for example `comments`, `versionedView`, `markdownDiff`, `renderedDiff`).
- Ship OSS with a no-op or local-only provider implementation.
- Ship hosted deployments with a private provider package maintained in a separate repo and consumed at build time.
- Enforce entitlement and access in hosted backend APIs (not only front-end flags).

Why this boundary:

- preserves clean domain ownership (`GraphDocument` mutation semantics remain explicit and focused),
- allows hosted review workflows to evolve independently of OSS runtime cadence,
- avoids coupling premium workflow logic into the core aggregate model.

Implementation sequence:

1. Define provider contracts and capability negotiation in core.
2. Implement and ship no-op OSS provider as default.
3. Build hosted provider package + hosted annotation/review APIs.
4. Add hosted build profile wiring to include private provider package.
5. Add contract tests to lock compatibility between core and provider versions.

## Summary

Current architecture is local-first and collaboration-ready through Yjs + service orchestration, with explicit use-case commands replacing broad node/edge patch commands in the protocol path and in major UI mutation handlers. The next major step is finalizing `CreateGroupWithChildren` atomic overlap policy, then removing remaining patch-style compatibility adapters (`RightPanel`) and adding CRDT text islands for full hybrid completion.
