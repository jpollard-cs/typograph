# Collaboration Handoff (Context Reset)

Date: 2026-02-16
Owner context: reset snapshot for restarting collaboration work without implicit assumptions.

## Purpose

This document is a **clean restart point** for collaboration architecture work.
It intentionally captures only verifiable repo state and explicit decisions from existing docs.

## Verified Repo Snapshot

- Working tree: dirty (untracked `docs/HANDOFF_COLLABORATION_RESET_2026-02-16.md`)
  (`git status -sb` -> `## develop` + `?? docs/HANDOFF_COLLABORATION_RESET_2026-02-16.md`)
- Current branch: `develop`
- Upstream for local `develop`: not configured (empty upstream from
  `git for-each-ref --format='%(upstream:short)' refs/heads/develop`)
- Recent commits (latest first):
  - `7fb2ff0` improving event log viewer capture
  - `37618b0` Merge pull request #135 from jpollard-cs/collaboration
  - `fee4ada` fixing e2e tests
  - `1f331f8` Merge branch 'main' into collaboration
  - `80f77c6` fixing lockfile

## Collaboration Source-of-Truth Docs

These are the canonical references for collaboration design right now:

1. `docs/ADR_001_HYBRID_COLLABORATION_MODEL.md`
2. `docs/COLLABORATION_ARCHITECTURE.md`
3. `docs/OFFLINE_COLLABORATION_MODEL.md`
4. `docs/collaboration_hybrid_architecture.schema.json`
5. `docs/collaboration_hybrid_architecture.typograph.json`

## Decisions Already Recorded (Do Not Re-litigate by Default)

From ADR-001 and related docs:

- Use a **hybrid model**:
  - semantic command/event ledger for intent and invariants
  - CRDT projection for convergence/sync
  - CRDT text islands for markdown collaboration
- Define commutativity classes and a v1 conflict policy matrix.
- Treat multi-entity operations as explicit atomic commands (not ad hoc patch sequences).
- Keep transport/provider concerns decoupled from domain semantics.

## Acceptance Criteria in ADR (Implementation Target)

ADR-001 defines implementation complete when:

1. Command envelope + accepted/rejected outcomes are used for graph mutations.
2. v1 conflict reason codes exist.
3. Semantic ledger supports export/import.
4. Markdown collaboration uses CRDT text structures.
5. Concurrency tests cover v1 conflict matrix.

## Known Current State (Re-verified)

- Command envelope and `accepted/rejected` outcomes are wired for explicit node/edge use-case commands via:
  - `src/modules/diagram/application/protocol/graphCommandProtocol.ts`
  - `src/modules/diagram/application/services/CollaborativeDiagramService.ts`
  - `src/ui/hooks/useGraphDocument.ts`
- Major UI mutation handlers already invoke explicit intent methods instead of broad patch updates:
  - `src/ui/handlers/useDragGrouping.ts`
  - `src/ui/hooks/useGroupAutoResize.ts`
  - `src/ui/handlers/useLayoutHandlers.ts`
  - `src/ui/handlers/useNodeHandlers.ts`
  - `src/ui/handlers/useGroupModeHandlers.ts`
  - `src/ui/hooks/useGraphSync.ts`
- Deterministic reason codes include delete-wins rows and stale-version rejection (`STALE_BASE_VERSION`).
- Repository-level semantic ledger export/import exists (`metadata + events`) via:
  - `src/modules/diagram/domain/repositories/IGraphStateRepository.ts`
  - `src/modules/diagram/infrastructure/yjs/YjsGraphRepository.ts`
- Concurrency tests cover delete-wins and explicit field-commutative rows in:
  - `src/modules/diagram/application/services/__tests__/CollaborativeDiagramService.test.ts`

## Remaining Gaps

- Atomic overlap policy and reason codes for `CreateGroupWithChildren` command conflicts.
- Remove remaining patch-style compatibility adapters in `useGraphDocument` + `RightPanel` (`updateNode`/`updateEdge`) after that UI path is migrated.
- Full command boundary coverage for aggregate operations (`batchUpdateNodes`, layout/group multi-entity workflows).
- Ledger status lifecycle (`accepted/rejected/confirmed`) and tooling workflows.
- CRDT markdown text islands (`Y.Text`) for collaborative descriptions.

## Local UAT Gate Before Collaboration Work Continues

The DescriptionEditor regression fixes are part of the local baseline and must
remain healthy before collaboration changes are evaluated:

1. Open split preview with a long, TOC-heavy document.
2. Edit at a deep scroll position and wait for preview rendering.
   - Focus, selection, and editor scroll position must remain stable.
   - The page and right panel must not jump back toward the top.
3. Scroll the editor and confirm the preview follows.
4. Blur the editor, scroll the preview, and confirm the editor follows.
5. Use a TOC link in preview and confirm it navigates inside the preview pane.
6. Open a Mermaid diagram fullscreen from document preview, close it, and
   confirm the document preview remains active.
7. Run the local performance fixture without committing or exposing its content:
   - `PW_DESCRIPTION_PERF_FIXTURE_PATH=tmp/test.md pnpm run test:e2e:perf`
8. Run the permanent regression suite:
   - `pnpm exec playwright test e2e/description-resize.spec.ts --project=chromium --workers=1`

Do not interpret passing collaboration domain tests as sufficient when this UI
gate fails; repair the editor baseline first.

## Practical Code Entry Points for Implementation

Primary files to inspect first:

- `src/modules/diagram/application/services/CollaborativeDiagramService.ts`
- `src/modules/diagram/domain/repositories/IGraphStateRepository.ts`
- `src/modules/diagram/infrastructure/yjs/YjsGraphRepository.ts`
- `src/modules/diagram/domain/collaboration/CollaborativeDocument.ts`
- `src/modules/diagram/infrastructure/yjs/YjsCollaborativeDocument.ts`
- `src/ui/hooks/useGraphDocument.ts`

Related tests:

- `src/modules/diagram/application/services/__tests__/CollaborativeDiagramService.test.ts`
- `src/modules/diagram/infrastructure/yjs/__tests__/YjsCollaborativeDocument.test.ts`
- `src/tests/integration/architectureFlow.test.ts`

## Recommended Re-entry Sequence (Low Context Risk)

1. **Atomic command policy**
   - Add explicit command + reason code handling for `CreateGroupWithChildren` overlap conflicts.
2. **Command coverage completion**
   - Route remaining non-CRUD graph mutations through command boundary where intended.
3. **Ledger lifecycle**
   - Add `accepted/rejected/confirmed` status metadata and export/import support for that model.
4. **CRDT text islands**
   - Introduce `Y.Text`-backed markdown description collaboration.
5. **Offline replay hardening**
   - Add outbox/sync-state persistence and replay tests for deterministic reconciliation.

## Immediate Next Task (Suggested)

Implement atomic command handling for `CreateGroupWithChildren` with deterministic overlap rejection reason codes, then extend concurrency tests to cover that matrix row.

## Notes for the Next Thread

If starting a new thread, provide this file plus:

- current branch
- whether any local changes exist
- target scope for the next PR (protocol only vs protocol+ledger)

That is sufficient to resume without requiring prior conversational context.
