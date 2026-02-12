# ADR-001: Hybrid Collaboration Model (Event-Sourced Graph + CRDT Projection)

- Status: Proposed
- Date: 2026-02-11
- Owners: Core architecture
- Related docs:
  - `docs/COLLABORATION_ARCHITECTURE.md`
  - `docs/OFFLINE_COLLABORATION_MODEL.md`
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
- `timestamp` (client-observed, not trusted as global order)

Server outcomes:

1. `Accepted`
   - `newVersion`
   - `eventId`
   - projection patch/update
2. `Rejected`
   - `reasonCode`
   - `currentVersion`
   - optional reconciliation hint/patch

## Commutative Event Sourcing Model

Commutative event sourcing in Typograph means:

- we maximize order-independent merges where domain-safe,
- we explicitly classify commands by commutativity,
- we enforce invariants at command acceptance boundaries.

### Commutativity classes

| Class                         | Definition                                       | Typical examples                                | Merge behavior                                          |
| ----------------------------- | ------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------- |
| **Always commutative**        | Result is equivalent regardless of command order | Update `NodeA.position` and `NodeB.label`       | Auto-merge; both accepted                               |
| **Conditionally commutative** | Commutes only if invariants remain true          | `UpdateNode(A.fieldX)` + `UpdateNode(A.fieldY)` | Auto-merge if fields/invariants do not conflict         |
| **Non-commutative**           | Order matters for correctness                    | `DeleteNode(A)` vs `AddEdge(B->A)`              | Deterministic policy (`delete wins`, reject/compensate) |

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
| `DeleteNode(A)` vs `UpdateNode(A)`                   | Delete wins                | Reject update                                 |
| `UpdateNode(A.fieldX)` vs `UpdateNode(A.fieldY)`     | Field-commutative          | Merge both                                    |
| `UpdateNode(A.fieldX)` vs `UpdateNode(A.fieldX)`     | Last accepted command wins | Deterministic overwrite                       |
| `DeleteEdge(E)` vs `UpdateEdge(E)`                   | Delete wins                | Reject update                                 |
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
   - Introduce command envelope and explicit `Accepted/Rejected` outcomes.
   - Implement v1 conflict reason codes.

2. **Phase 2: Ledger formalization**
   - Persist canonical semantic ledger in parallel with current projection flow.
   - Keep current runtime behavior stable.

3. **Phase 3: CRDT text islands**
   - Move markdown description fields to CRDT text structures.
   - Keep topology events semantic and validated.

4. **Phase 4: Tooling and UX**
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
2. Conflict reason codes exist for the v1 matrix above.
3. Semantic ledger can be exported/imported.
4. Markdown description collaboration uses CRDT text structures.
5. Concurrency tests cover the v1 conflict matrix.
