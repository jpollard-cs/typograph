# Collaboration Architecture

This document reflects the current collaboration runtime in the app and the planned evolution discussed for conflict handling, offline workflows, and extensibility.

## Current Runtime Architecture

```mermaid
flowchart TB
    UI[React UI + Hooks]
    UGD[useGraphDocument]
    CDS[CollaborativeDiagramService]
    GD[GraphDocument domain model]
    REPO[IGraphStateRepository]
    YJS[YjsGraphRepository]
    IDB[(IndexedDB)]

    UI --> UGD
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

- Applies user operations (`addNode`, `updateNode`, `addEdge`, grouping, etc.).
- Persists to repository and records domain events.
- Subscribes to repository changes and rehydrates the domain model from repository snapshots.
- Emits domain events for plugin and audit surfaces.

`GraphDocument` remains the core domain model. It still includes repository integration methods for compatibility, but the production UI path goes through `CollaborativeDiagramService`.

## Repository Model (Current)

`YjsGraphRepository` stores:

- `nodes`: `Y.Map<TGraphNode>`
- `edges`: `Y.Map<TGraphEdge>`
- `events`: `Y.Array<GraphDomainEvent>`
- `meta`: `Y.Map` for title/theme/config/version

Undo/redo uses `Y.UndoManager` with local-origin tracking and batch boundaries.

## Conflict Behavior Today

Today, node/edge persistence is whole-object at map-key granularity.

- Concurrent edits to different node IDs or edge IDs merge well.
- Concurrent edits to the same node/edge map key are resolved by CRDT semantics at that key.
- Because each write currently replaces the full node/edge object, independent field edits on the same entity can still clobber each other.

This is why field-level CRDT structures remain an important hardening follow-up.

## Persistence and Export

- IndexedDB (`y-indexeddb`) is the local durable store.
- Repository metadata writes are explicitly flushed to reduce stale metadata races.
- The repository supports JSON and binary export/import APIs for portability.

## Planned Evolution

### 1. Hybrid ledger + CRDT projection

Planned direction:

- Keep a canonical semantic command/event ledger as the source of intent.
- Maintain a CRDT projection for real-time collaboration and local-first UX.
- Use the projection for live syncing and UI state convergence.
- Keep the ledger for auditability, replayability, and source-control-friendly diffs.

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

These should replicate as semantic units, not ad-hoc partial mutations.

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

## Summary

Current architecture is already local-first and collaboration-ready through Yjs + service orchestration. The next major step is a hybrid model where semantic events become the canonical conflict/replay layer, while CRDT remains the real-time convergence and transport-friendly projection.
