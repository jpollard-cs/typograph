# ADR-001: Hybrid Collaboration Model (Event-Sourced Graph + CRDT Projection)

- Status: Accepted (In Progress)
- Date: 2026-02-11
- Owners: Core architecture
- Related docs:
  - `docs/COLLABORATION_ARCHITECTURE.md`
  - `docs/OFFLINE_COLLABORATION_MODEL.md`
  - `docs/adr/0003-semantic-document-merge-and-conflict-resolution.md`
  - `docs/COLLABORATION_USE_CASE_COMMAND_MIGRATION_PLAN_2026-02-17.md`
  - `docs/SERVICE_LAYER.md`
  - `docs/PLUGIN_ARCHITECTURE.md`

## Context

Typograph currently uses a local-first collaborative runtime centered on `YjsGraphRepository` (Yjs + IndexedDB) and `CollaborativeDiagramService`.

This gives strong convergence properties, but we need to improve:

1. Semantic conflict handling for graph invariants (for example: node deletion vs concurrent edge creation).
2. Human-readable history for source-control workflows, auditing, and reconciliation.
3. Offline collaboration strategy that supports deterministic conflict outcomes.
4. Clear boundaries between:
   - semantic intent,
   - real-time convergence transport,
   - text collaboration.

## Decision

Adopt a **hybrid architecture**:

1. **Canonical semantic command/event ledger** for graph semantics and invariants.
2. **CRDT projection** for convergence and live synchronization.
3. **CRDT islands for text collaboration** (node descriptions/markdown), while graph topology stays command/event validated.

In this model:

- The ledger is the source of truth for _intent_.
- The CRDT projection is the source of truth for _replicated state convergence_.
- Clients can remain largely unaware of internal event-sourcing semantics in normal operation.

## Implementation snapshot (2026-02-16)

| Area                                                                             | Status  | Evidence                                                                                                                                                                          |
| -------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Command envelope + `accepted/rejected` outcomes for explicit node/edge use-cases | Partial | `src/modules/diagram/application/protocol/graphCommandProtocol.ts`, `src/modules/diagram/application/services/CollaborativeDiagramService.ts`, `src/ui/hooks/useGraphDocument.ts` |
| Deterministic reason codes (including delete-wins + stale base version)          | Partial | `src/modules/diagram/application/protocol/graphCommandProtocol.ts`, `src/modules/diagram/application/services/__tests__/CollaborativeDiagramService.test.ts`                      |
| Semantic ledger export/import API                                                | Partial | `src/modules/diagram/domain/repositories/IGraphStateRepository.ts`, `src/modules/diagram/infrastructure/yjs/YjsGraphRepository.ts`                                                |
| CRDT text islands (`Y.Text`) for markdown descriptions                           | Missing | Not yet implemented in Yjs collaboration modules                                                                                                                                  |
| Concurrency matrix tests                                                         | Partial | Delete-wins and field-merge rows covered in `src/modules/diagram/application/services/__tests__/CollaborativeDiagramService.test.ts`; atomic overlap row still pending            |

## Why this decision

### Chosen because

- Preserves domain correctness and explicit invariants.
- Maintains local-first UX and resilient merge behavior.
- Improves source-control portability and conflict explainability.
- Avoids building bespoke text merge logic for markdown editing.

### Not chosen

1. **Pure CRDT for all semantics**
   - Great convergence, weak intent/audit semantics for graph-specific business rules.
2. **Pure event sourcing with no CRDT**
   - Strong intent semantics, weaker real-time/offline text collaboration ergonomics.

## Architectural boundaries

### Domain and aggregate boundaries

- `GraphDocument` is the semantic boundary for topology-level invariants.
- `Node` and `Edge` remain domain entities/value objects with stable IDs.
- Edge validity depends on node existence and graph constraints.
- Multi-entity operations (grouping/reparent/layout batch) are first-class commands.

### Responsibility split

1. **Command layer**
   - Receives semantic intents (JSON-RPC command envelope).
   - Validates invariants against current semantic version.
   - Emits accepted/rejected outcome.

2. **Ledger**
   - Appends accepted semantic events.
   - Supports replay, audit, and offline reconciliation tooling.

3. **Projection**
   - Applies accepted events to CRDT state for synchronized clients.
   - Publishes compact updates (patches/deltas) and version metadata.

4. **Text collaboration**
   - Description markdown uses CRDT text structures (`Y.Text` or equivalent) behind the same semantic envelope.

## Command protocol (initial)

Each command includes:

- `commandId` (idempotency key)
- `baseVersion` (client-observed semantic version)
- `type`
- `payload`
- `actorId`
- `createdAt` (client-observed, not trusted as global order)

Current outcomes returned by the application service:

1. `Accepted`
   - `documentVersion`
   - `commandId`
   - `commandType`
2. `Rejected`
   - `reasonCode`
   - `documentVersion`
   - `commandId`
   - `commandType`
   - `error` (domain error payload)

## Commutative Event Sourcing Model

Commutative event sourcing in Typograph means:

- we maximize order-independent merges where domain-safe,
- we explicitly classify commands by commutativity,
- we enforce invariants at command acceptance boundaries.

### Commutativity classes

| Class                         | Definition                                       | Typical examples                               | Merge behavior                                          |
| ----------------------------- | ------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------- |
| **Always commutative**        | Result is equivalent regardless of command order | `MoveNode(NodeA)` and `RenameNode(NodeB)`      | Auto-merge; both accepted                               |
| **Conditionally commutative** | Commutes only if invariants remain true          | `RenameNode(A)` + `SetNodeData(A.description)` | Auto-merge if fields/invariants do not conflict         |
| **Non-commutative**           | Order matters for correctness                    | `DeleteNode(A)` vs `AddEdge(B->A)`             | Deterministic policy (`delete wins`, reject/compensate) |

### Required invariants by class

| Invariant area        | Requirement                                             | Class impact                                             |
| --------------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| Entity identity       | Node/edge IDs are immutable and stable                  | Enables always/conditional merges                        |
| Referential integrity | Edges must reference existing nodes                     | Forces non-commutative policy for delete/reference races |
| Aggregate atomicity   | Group/reparent/layout batch is all-or-nothing           | Treated as non-commutative command unit                  |
| Version monotonicity  | Accepted commands advance semantic version exactly once | Required for deterministic replay/reconcile              |
| Idempotency           | Replayed command with same `commandId` is no-op         | Required for offline retry safety                        |

### Design rule

Default every new command to **non-commutative** until explicitly classified and tested as always/conditional commutative.

## Conflict policy matrix (v1)

These policies are deterministic and explicit.

| Concurrent intents                                   | Policy                     | Outcome                                       |
| ---------------------------------------------------- | -------------------------- | --------------------------------------------- |
| `DeleteNode(A)` vs `AddEdge(B->A)`                   | Delete wins                | Reject/compensate edge creation               |
| `DeleteNode(A)` vs `RenameNode(A)`                   | Delete wins                | Reject rename                                 |
| `RenameNode(A)` vs `SetNodeData(A.description)`      | Field-commutative          | Merge both                                    |
| `RenameNode(A)` vs `RenameNode(A)`                   | Last accepted command wins | Deterministic overwrite                       |
| `DeleteEdge(E)` vs `RelabelEdge(E)`                  | Delete wins                | Reject relabel                                |
| Any command with stale `baseVersion`                 | Version check              | Reject command (`STALE_BASE_VERSION`)         |
| `CreateGroupWithChildren` vs overlapping reparent op | Atomic command boundary    | Ordered acceptance/rejection at command level |

Notes:

- Exact tie-break behavior is defined by authoritative acceptance order, not wall-clock.
- Rejections must include machine-readable reason codes for UX conflict messaging.

## Offline and source-control implications

### Offline

- Client can queue commands with `baseVersion`.
- On reconnect, server evaluates queued commands against latest version.
- Accepted commands apply normally; rejected commands return explicit reasons.

### Source control

- Export semantic ledger + snapshots for human-readable diffs.
- Provide merge tooling that operates on semantic command streams where possible.
- CRDT projection remains implementation detail for live convergence.

## Migration plan

1. **Phase 1: Protocol + policy**
   - Status: **in progress**
   - Introduce command envelope and explicit `Accepted/Rejected` outcomes.
   - Implement v1 conflict reason codes.
   - Explicit node/edge use-case command handlers are implemented; group/layout atomic overlap policy is pending.

2. **Phase 2: Ledger formalization**
   - Status: **in progress**
   - Persist canonical semantic ledger in parallel with current projection flow.
   - Keep current runtime behavior stable.
   - Export/import at repository level is implemented; ledger status metadata is pending.

3. **Phase 3: CRDT text islands**
   - Status: **not started**
   - Move markdown description fields to CRDT text structures.
   - Keep topology events semantic and validated.

4. **Phase 4: Tooling and UX**
   - Status: **not started**
   - Add reconciliation UX for rejected offline commands.
   - Add CLI merge/import/export helpers for semantic streams.

## Consequences

### Positive

- Better correctness for graph invariants.
- Better auditability and replay semantics.
- Better UX for collaborative markdown editing.
- Better long-term support for hosted and offline-first workflows.

### Negative

- Increased implementation complexity (ledger + projection lifecycle).
- Need to maintain deterministic policy matrix and tests.
- Requires careful versioning and migration strategy.

## Non-goals (for this ADR)

- Defining final network transport/provider implementation.
- Fully peer-to-peer reconciliation semantics for all command classes.
- Replacing all existing persistence code in one step.

## Acceptance criteria

This ADR is considered implemented when:

1. Command envelope and acceptance/rejection responses are in use for graph mutations.
   Current: **partial**
2. Conflict reason codes exist for the v1 matrix above.
   Current: **partial**
3. Semantic ledger can be exported/imported.
   Current: **partial** (API implemented; richer status lifecycle pending)
4. Markdown description collaboration uses CRDT text structures.
   Current: **missing**
5. Concurrency tests cover the v1 conflict matrix.
   Current: **partial**
