# Offline Collaboration Model (Portable Backend + Hybrid Ledger/CRDT)

This document answers two practical questions:

1. How do we keep UI hooks simple (not fully event-sourcing aware)?
2. How do we still get a reliable offline ledger and deterministic reconciliation?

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

When offline, commands still go through the same command path:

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

## Critical Components to Change

| Component                     | Current role                  | Required change                                                                       |
| ----------------------------- | ----------------------------- | ------------------------------------------------------------------------------------- |
| `useGraphDocument` / hooks    | Direct app orchestration      | Route mutations through Collaboration API facade only                                 |
| `CollaborativeDiagramService` | Command orchestration         | Become explicit command handler with `Accepted/Rejected` outcomes and reason codes    |
| `YjsGraphRepository`          | Projection persistence + sync | Treat as projection store; add projection-apply semantics from canonical events       |
| Local persistence             | Yjs + metadata                | Add durable ledger + outbox + sync cursor tables                                      |
| Network layer                 | Provider-specific sync        | Add sequenced command sync protocol with idempotency/version checks                   |
| Conflict UX                   | Implicit behavior             | Add explicit conflict states and user-facing reconciliation hints                     |
| Test suite                    | Unit/e2e behavior tests       | Add concurrency matrix tests (delete-vs-edge, same-field races, offline queue replay) |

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
- Grouping/reparenting/layout batch operations are atomic command units.

## Open Questions

1. Should offline local acceptance be "strict" (enforce all invariants immediately) or "lenient" (allow temporary pending states)?
2. Should rejected commands always generate compensation events, or only ledger metadata + projection correction?
3. How much conflict detail is exposed in UI vs CLI reports?
