# Collaboration Use-Case Command Migration Plan

Date: 2026-02-17  
Status: Active (demo profile, no backward-compatibility requirement)

## Problem Statement

Broad patch-style commands (`UpdateNode`, `UpdateEdge`) encouraged optional payload permutations and blurred intent. This increased defensive branching and made invalid-state risk harder to reason about.

## Goals

1. Keep collaboration mutations use-case driven and explicit.
2. Eliminate generic patch command fallbacks.
3. Preserve deterministic command outcomes (`accepted/rejected`) and reason codes.
4. Keep pre-commit and e2e stability while tightening intent boundaries.

## Principles

1. One command = one explicit intent.
2. If an incoming UI mutation does not map to supported intents, reject it.
3. For multi-intent UI updates, execute an explicit sequence of supported commands.
4. Prefer predictable behavior over permissive payload acceptance.

## Current Implementation State

Completed:

1. Removed command protocol support for `UpdateNode` and `UpdateEdge`.
2. Removed `executeUpdateNodeCommand` and `executeUpdateEdgeCommand` handlers from `CollaborativeDiagramService`.
3. Updated `useGraphDocument` node/edge mutation routing:
   - Supports only explicit intent shapes.
   - Executes explicit command sequences for approved multi-intent shapes (for example `RenameNode` + `SetNodeData`).
   - Rejects unsupported patch-key combinations with validation errors.
4. Updated command/concurrency tests to explicit command semantics (`RenameNode`, `SetNodeData`, `RelabelEdge`, etc.).
5. Migrated major UI mutation boundaries from generic patch calls to explicit intents:
   - `useDragGrouping`: `moveNode` / `reparentNode` / `setNodeData`
   - `useGroupAutoResize`: `moveNode` / `setNodeData`
   - `useLayoutHandlers`: `setNodeData`
   - `useNodeHandlers`: `reparentNode`
   - `useGroupModeHandlers` fallback path: `reparentNode` / `setNodeData`
   - `useGraphSync` edge/node edit callbacks: `relabelEdge` / `restyleEdge` / `setNodeData`
6. Re-ran validation gates:
   - typecheck
   - unit suite via pre-commit
   - full e2e suite

## Remaining Follow-Through

1. Remove remaining compatibility patch adapters (`updateNode` / `updateEdge`) from `useGraphDocument` and migrate `RightPanel` mutation handlers to explicit intent callbacks.
2. Define explicit command policy for atomic overlap conflicts in `CreateGroupWithChildren`.
3. Continue command-surface hardening for remaining aggregate operations (`batchUpdateNodes`, layout/group multi-entity workflows).
