# Offline Collaboration Model (Portable Backend + Hybrid Ledger/CRDT)

This document answers two practical questions:

1. How do we keep UI hooks simple (not fully event-sourcing aware)?
2. How do we still get a reliable offline ledger and deterministic reconciliation?

## Current implementation snapshot (2026-07-18)

- Node/edge CRUD commands use typed envelopes (`commandId`, `baseVersion`, `type`, `actorId`, `createdAt`, `payload`) with explicit `accepted/rejected` outcomes.
- Command execution rejects stale versions deterministically (`STALE_BASE_VERSION`).
- `useGraphDocument` routes node/edge CRUD through `executeGraphCommand(...)`.
- Repository exposes events-only semantic ledger export/import (`metadata + events`).
- Yjs + IndexedDB provide durable local projection state, but nodes and edges are whole-object map values and markdown is not `Y.Text`.
- Portable JSON does not retain Yjs causal history; there is no source-control merge command or conflict workspace yet.
- Current matrix tests share one repository rather than partitioning and rejoining independent replicas.
- Durable outbox records, sync cursors, and hosted reconciliation loop are not implemented yet.

## Architecture Typograph (Target)

```mermaid
flowchart LR
    UI["UI (React + hooks)"]
    API["Collaboration API (same shape online/offline)"]
    APP["CollaborativeDiagramService (command handling + invariants)"]
    LEDGER["Command/Event Ledger (local durable log)"]
    PROJ["CRDT Projection (Yjs doc/maps/text)"]
    OUTBOX["Outbox + Sync State (IndexedDB)"]
    SYNC["Sync Engine"]
    RPC["Remote JSON-RPC API"]
    SERVER["Hosted Sequencer + Validator"]
    PEERS["Other clients"]

    UI --> API
    API --> APP
    APP --> LEDGER
    APP --> PROJ
    APP --> OUTBOX
    OUTBOX --> SYNC
    SYNC --> RPC
    RPC --> SERVER
    SERVER --> RPC
    RPC --> SYNC
    SYNC --> LEDGER
    SYNC --> PROJ
    SERVER --> PEERS
```

## Key Point

The UI does not need deep event-sourcing semantics.
It always calls one collaboration API (`addNode`, `updateNode`, `addEdge`, etc.).
The collaboration backend (portable local adapter or hosted server) owns:

- command validation,
- event append/reject decisions,
- CRDT projection updates,
- reconciliation outcomes.

## Offline Execution Flow

Target flow when offline:

1. UI issues command with `commandId` + `baseVersion`.
2. Local portable backend validates against local projection/invariants.
3. Local backend appends command/event to local ledger.
4. Local backend applies to CRDT projection.
5. UI updates immediately from projection.
6. Command stays in outbox for later sync.

```mermaid
sequenceDiagram
    participant UI as UI Hook
    participant API as Collaboration API
    participant APP as Local Command Handler
    participant LOG as Local Ledger
    participant CRDT as Local CRDT Projection
    participant OB as Outbox

    UI->>API: execute(commandId, baseVersion, payload)
    API->>APP: validate + apply
    APP->>LOG: append local event (pending/branch)
    APP->>CRDT: apply projection update
    APP->>OB: enqueue sync item
    APP-->>UI: accepted locally + updated projection
```

## Reconnect/Reconciliation Flow

On reconnect:

1. Sync engine sends queued commands/events to server sequencer.
2. Server accepts/rejects with authoritative version and reason codes.
3. Local ledger marks entries as `confirmed` or `rejected`.
4. Local projection is reconciled using authoritative updates (plus compensations if needed).
5. UI gets normal state updates and optional conflict notifications.

```mermaid
sequenceDiagram
    participant SYNC as Sync Engine
    participant RPC as JSON-RPC
    participant S as Hosted Sequencer
    participant LOG as Local Ledger
    participant CRDT as Local Projection

    SYNC->>RPC: push pending commands/events
    RPC->>S: validate + sequence
    S-->>RPC: accepted/rejected + newVersion + patch/hint
    RPC-->>SYNC: reconciliation batch
    SYNC->>LOG: mark confirmed/rejected
    SYNC->>CRDT: apply authoritative patch/compensation
```

## Why this uses the portable backend correctly

Yes, we should use the portable backend here.

Use the same application-layer command handler in two runtime modes:

1. Local mode (in-browser or local process):
   - validates and appends to local ledger,
   - updates local projection immediately,
   - manages outbox.
2. Hosted mode:
   - authoritative sequencing/validation for multi-client convergence.

The API contract stays consistent, so UI code remains stable.

## Implementation Status and Required Changes

| Component                     | Current role                                      | Status      | Required change                                                                                                              |
| ----------------------------- | ------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `useGraphDocument` / hooks    | App orchestration + command meta creation         | Partial     | Route remaining topology mutations (`createGroupWithChildren`, layout-related multi-entity changes) through command boundary |
| `CollaborativeDiagramService` | Command orchestration and repository coordination | Partial     | Extend command handling from CRUD into atomic multi-entity operations                                                        |
| `YjsGraphRepository`          | Projection persistence + event/meta storage       | Partial     | Keep as projection store and add richer ledger metadata lifecycle (`accepted/rejected/confirmed`)                            |
| Local projection persistence  | Yjs + IndexedDB                                   | Implemented | Retain while consolidating duplicate Yjs wrappers                                                                            |
| Outbox and sync cursors       | None                                              | Missing     | Add durable outbox + sync cursor state                                                                                       |
| Network layer                 | Provider-specific sync                            | Missing     | Add sequenced command sync protocol with idempotency/version checks                                                          |
| Conflict UX                   | Error surfaced from domain errors                 | Partial     | Add explicit reconciliation hints and user-facing conflict flows                                                             |
| Test suite                    | Unit/e2e behavior tests                           | Partial     | Add remaining matrix coverage for atomic overlap conflicts and offline replay                                                |

## Recommended Initial Data Shapes

Minimum local durable records:

1. `command_outbox`
   - `commandId`, `baseVersion`, `type`, `payload`, `actorId`, `createdAt`, `status`
2. `event_ledger`
   - `eventId`, `origin` (`local`/`remote`), `sequence`, `type`, `payload`, `status`, `reasonCode?`
3. `sync_state`
   - `lastAckedVersion`, `lastSyncedEventId`, `branchId`

## Commutativity in Offline Replay

Offline replay uses the commutativity classes from `ADR_001_HYBRID_COLLABORATION_MODEL.md`:

| Class                         | Offline queue behavior                                  | Reconnect behavior                                                  |
| ----------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------- |
| **Always commutative**        | Apply locally immediately; mark pending                 | Usually confirmed directly; projection patch is additive            |
| **Conditionally commutative** | Apply locally with invariant checks                     | Confirm if invariant still holds; otherwise reject with reason code |
| **Non-commutative**           | Optionally allow local tentative apply (feature policy) | Sequencer decides authoritative order and returns accept/reject     |

### Practical recommendation

Use strict local validation for non-commutative commands by default.

- If command cannot be proven valid locally, keep it queued but unapplied.
- For lenient mode, any speculative apply must be reversible via compensation.

This preserves a predictable offline UX and avoids hidden topology corruption.

## Practical Policy Defaults (v1)

- Delete wins over updates/references to deleted entities.
- Different fields on same node may merge if independent.
- Same field writes resolve by authoritative acceptance order.
- Stale `baseVersion` commands are rejected deterministically.
- Grouping/reparenting/layout batch operations are atomic command units.

## Open Questions

1. Should rejected commands always generate compensation events, or only ledger metadata + projection correction?
2. How much conflict detail is exposed in UI vs CLI reports?
