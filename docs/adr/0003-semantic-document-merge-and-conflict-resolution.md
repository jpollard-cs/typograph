# ADR-0003: Semantic document merge and conflict resolution

- Status: Accepted; implementation in progress
- Date: 2026-07-18
- Related:
  - `docs/adr/0001-portable-documents-versioned-runtime-and-cli.md`
  - `docs/ADR_001_HYBRID_COLLABORATION_MODEL.md`
  - `docs/COLLABORATION_ARCHITECTURE.md`
  - `docs/OFFLINE_COLLABORATION_MODEL.md`
  - `docs/spec/typograph-document-2.0.md`
  - `docs/spec/typograph-merge-1.0.md`
  - `docs/spec/plugin-mutation-1.0-draft.md`

## Context

Typograph documents are portable JSON data. A user may keep them in source
control beside the system they explain, but source control is optional and is
not part of the document definition.

Portable JSON is a materialized snapshot. It does not retain Yjs client clocks,
state vectors, deleted-item tombstones, or update history. Two JSON files that
share an ancestor therefore cannot be merged by reconstructing independent Yjs
documents and expecting CRDT convergence.

The current canonical schema stores `position` on each node beside its semantic
fields. Other presentation state is spread across node data, edge handles, and
document configuration. Stable node and edge IDs give us a strong basis for a
schema-aware merge, but the current presentation boundary is not yet explicit.

The active collaboration repository currently stores each complete node and edge
as one plain object under a `Y.Map` key. Yjs can converge changes to different
entity IDs, but concurrent writes to different fields of the same entity still
compete at whole-object granularity. Markdown is a plain string rather than
`Y.Text`. IndexedDB persistence is implemented, while a provider, durable outbox,
shared semantic revision, and true partition/rejoin tests are not.

## Decision

Treat source-control merge and CRDT replication as separate application use
cases that share domain policies and validation.

1. `typograph merge` will perform a deterministic, schema-aware three-way merge
   over a common base, ours, and theirs.
2. CRDT updates will remain an implementation detail for replicas that retain a
   common Yjs lineage and exchange binary updates.
3. Neither path may bypass graph aggregate invariants.
4. Expected merge conflicts are returned as typed data, not thrown as side
   effects.
5. The canonical document remains valid portable JSON. Unresolved conflict state
   lives in a separate, machine-readable merge report rather than JSON conflict
   markers or hidden executable data.

## Application boundary

The merge engine belongs in a shared internal application/domain module consumed
by the CLI and browser UI. The CLI adapter owns file reads, atomic writes, exit
codes, and Git integration. The UI adapter owns visualization and user choices.

A strongly typed result should distinguish the three expected outcomes:

```ts
type MergeDocumentResult =
  | {
      status: 'merged'
      document: TTypographDocument
      notices: MergeNotice[]
    }
  | {
      status: 'needs-review'
      candidate: TTypographDocument
      conflicts: MergeConflict[]
      notices: MergeNotice[]
    }
  | {
      status: 'rejected'
      errors: MergeInputError[]
    }
```

The use case accepts an object parameter so the roles cannot be confused:

```ts
mergeTypographDocuments({ base, ours, theirs, policy })
```

Invalid files and unsupported schema versions are rejected at the boundary.
Schema 2 has no document identity field, so callers establish ancestry out of
band; a future explicit identity must also match. Ordinary semantic conflicts
produce `needs-review`. Impossible internal states remain loud failures.

## Domain events as optional merge evidence

The current Yjs repository preserves `GraphDomainEvent` values in its shared
`events` array, so clients that synchronize the same repository can retain useful
semantic history. Those events can improve merge explanations and preserve the
intent of operations such as node deletion, movement, and grouped transactions.

They cannot currently be the only source-control merge input:

- Canonical `typograph.document` files intentionally omit session event history.
- Opening a canonical document creates a runtime model with an empty event list.
- The current event vocabulary does not cover every durable change, including
  all metadata, configuration, type-system, edge-handle, and atomic layout intent.
- Events do not consistently carry the accepted command ID, actor, base semantic
  revision, outcome status, causal parent, or authoritative sequence.
- Concurrent insertion order in a replicated Yjs array is deterministic, but it
  is not an authoritative domain acceptance order.

The merger will therefore treat a semantic journal as an optional accelerator
and explainer:

1. Validate the journal schema, document identity, and common base digest.
2. Replay each branch suffix independently through aggregate use cases.
3. Compare each replayed document digest with that branch's materialized
   snapshot.
4. Use event intent and transaction boundaries only when replay reproduces the
   snapshot exactly.
5. Fall back to structural three-way merge, with a notice, when the journal is
   missing, incomplete, or inconsistent.

A future data-only `*.typograph-ops.json` sidecar may carry accepted semantic
operations for teams that want richer reviews and merges. It is distinct from
undo/redo history and remains optional. The portable snapshot is always
sufficient input for the baseline merger.

## CLI shape

The initial command should be explicit:

```text
typograph merge \
  --base ancestor.typograph.json \
  --ours current.typograph.json \
  --theirs incoming.typograph.json \
  --output merged.typograph.json \
  --report merged.typograph.merge.json
```

Useful modes:

- `--check`: classify the merge without writing the document.
- `--json`: emit the typed result for automation and agents.
- `--interactive`: open the local conflict workspace through the existing CLI
  loopback runtime.
- A later Git merge-driver adapter can translate `%O`, `%A`, and `%B` into the
  same use case. Git-specific behavior must not enter the merge domain.

Writes are atomic and occur only after schema and aggregate validation. A merge
that needs review returns a nonzero exit status and writes a report when a report
path was requested. It does not silently choose a destructive winner.

## Merge identity and field rules

Nodes and edges are matched by stable ID, not array index. Object fields are
compared recursively against the base. Array behavior is field-specific; a
generic array union is unsafe because some arrays represent order.

### Entity identity

Nodes remain entities with stable IDs. A node can be renamed, moved, restyled,
reparented, or substantially rewritten while remaining the same node referenced
by edges, events, comments, and external tooling. Its position, label, style, and
other immutable substructures may be modeled as value objects without changing
the node's entity identity.

Inferring identity from spatial proximity, similar values, or matching input and
output neighborhoods is not a safe primary merge rule:

- a layout operation can move every node,
- distinct nodes may intentionally have identical content and topology,
- symmetric subgraphs can have several equally plausible matchings,
- renames and type changes reduce value similarity precisely when identity is
  most important,
- one mistaken match requires rewriting edge and grouping references and can
  silently join unrelated histories.

Heuristic graph matching may be offered as a recovery suggestion for imported
documents with missing or regenerated IDs. Such matches are notices requiring
confirmation, not automatic identity decisions. Importers may later supply a
stable external or semantic key, and conflict resolution may record explicit ID
aliases when a user confirms a match.

### Automatically resolvable

| Situation                                                   | Result                 |
| ----------------------------------------------------------- | ---------------------- |
| Only one side changed a field                               | Take the changed value |
| Both sides made the same change                             | Take the shared value  |
| Different existing entity IDs changed                       | Keep both changes      |
| Different fields on one entity changed                      | Merge the fields       |
| Different nested JSON paths changed                         | Merge the paths        |
| Separate Markdown lines or blocks changed                   | Merge the text         |
| One side added a unique node or edge ID                     | Add the entity         |
| One side deleted an otherwise unchanged entity              | Apply the deletion     |
| Unknown extension fields changed at different JSON pointers | Preserve both          |

Every automatic result is then validated for referential integrity, containment,
schema constraints, type dependencies, and configured graph invariants.

### Needs review

| Situation                                                     | Guided choices                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Same scalar field changed differently                         | Ours, theirs, base, or custom                                             |
| Both sides changed overlapping Markdown lines                 | Ours, theirs, base, or custom text                                        |
| Entity deleted on one side and edited on the other            | Delete or restore edited entity                                           |
| Both sides added the same ID differently                      | Ours, theirs, or keep both with a regenerated ID and rewritten references |
| Both sides moved the same node differently                    | Ours, theirs, custom position, or re-layout affected region               |
| Both sides reparented the same node                           | Choose parent and validate containment                                    |
| Edge endpoint changed differently                             | Choose topology and validate references                                   |
| A merged edge references a deleted node                       | Restore node, drop edge, or retarget edge                                 |
| Combined changes create a forbidden cycle or invalid group    | Edit topology in the visual resolver                                      |
| Same dependency ID resolves to different version or integrity | Choose a trusted artifact and refresh the lock                            |
| Same unknown extension path changed differently               | Ours, theirs, base, or extension-provided resolver                        |
| Both sides changed meaningful array order                     | Choose an order or edit explicitly                                        |

Delete-wins may be offered as a policy recommendation, but delete-versus-edit is
still reported for review in source-control merges because data loss is otherwise
easy to miss.

### Markdown text

Canonical node Markdown remains an ordinary string. Source-control merge uses a
bounded, line-preserving diff3 policy for node descriptions and explicit node
Markdown fields. Separate paragraphs or fenced blocks can therefore merge
without introducing block IDs or coupling the portable format to one editor.

Overlapping hunks remain typed conflicts with one-based line ranges and exact
base, ours, and theirs text. The review candidate keeps ours only for the
unresolved hunk and still includes compatible changes from both branches. It
never writes textual conflict markers into the JSON document. Inputs beyond the
text comparison budget use the ordinary scalar conflict policy.

### Notices rather than hard conflicts

The merger may flag structurally valid but suspicious results, including
duplicate equivalent edges with different IDs, newly unreachable nodes, large
layout churn, unresolved type references, or a runtime-version requirement that
increased on only one branch.

## Layout treatment

The first merge implementation can treat `position`, dimensions, edge handles,
and other presentation fields as named field paths. It must not average positions
or mix two full auto-layout runs node by node without an explicit user choice.

When both sides changed a substantial portion of layout state, report one layout
conflict group with these options:

1. Keep our layout.
2. Keep their layout.
3. Keep semantic changes and recompute layout.
4. Review selected node positions manually.

A later additive schema version should make presentation projections explicit,
for example named `views` or `layouts` keyed by stable node and edge IDs. That
would support multiple layouts and cleaner merge policy. It should not block the
initial entity-aware merger.

## Guided conflict workspace

The browser resolver should open a merge report and candidate document without
requiring a hosted service.

- A conflict list groups topology, content, layout, type-system, and metadata
  issues.
- The graph overlays base, ours, and theirs, with moved-node ghosts and changed
  edges visible in context.
- Content conflicts use a three-way text or structured-data editor.
- Layout conflicts offer whole-layout selection and re-layout before per-node
  editing.
- Each choice reruns affected invariants immediately.
- The final write remains disabled until all required conflicts are resolved and
  the complete document validates.
- The report records explicit resolutions so a user can pause, resume, or review
  the merge decision in a pull request.

The same report is suitable for a future GitHub Action that attaches a rendered
diff and merge artifact. A hosted collaboration service is not required.

## CRDT implications

CRDTs work well offline when replicas retain a common causal history and later
exchange updates. They do not infer that history from two materialized JSON
snapshots.

Before advertising multi-replica offline collaboration, the runtime needs:

1. One maintained Yjs repository abstraction instead of parallel wrappers.
2. Field-level shared types for independently editable node and edge fields.
3. `Y.Text` or an equivalent text CRDT for markdown.
4. A durable outbox, sync cursor, idempotency records, and persisted semantic
   revision.
5. A provider boundary for hosted or peer synchronization.
6. Tests that create independent replicas, partition them, apply concurrent
   changes, exchange updates in different orders, and assert both convergence and
   graph invariants.

The canonical JSON document should remain independent of this runtime metadata.
An optional binary collaboration sidecar may preserve Yjs lineage for specialized
workflows, but it is not the source-control merge format.

## Security and extension rules

Merge operates on validated data only. Opening a merge report does not execute
plugins or extension code. Unknown extension fields use the generic recursive
policy until a separately trusted, data-only resolver contract exists. Stateful
plugins may have lifecycle hooks when their runtime is explicitly installed,
trusted, enabled, and capability-scoped. Hooks receive immutable context and a
typed host command port; merge, diff, validation, journal replay, and document
preview never invoke them. Plugins declare extension merge semantics as
validated data, as specified in
`docs/spec/plugin-mutation-1.0-draft.md`. Inputs and reports have byte, depth,
entity-count, and conflict-count limits.

## Delivery sequence

1. Add pure entity-aware `diff` and three-way `merge` domain services with table
   tests for every policy row. Completed, including bounded Markdown diff3.
2. Add CLI `diff`, `merge --check`, typed JSON output, reports, and atomic output.
   Completed for the non-interactive workflow.
3. Add the optional Git merge-driver adapter.
4. Add the browser conflict workspace using the same application service.
5. Evolve layout projections based on merge evidence rather than speculation.
6. Refactor the CRDT repository and add true offline replica tests as a separate
   collaboration track.

## Consequences

### Positive

- Source-control users get deterministic, domain-aware merges without requiring
  a server or leaking CRDT internals into documents.
- CLI automation and UI guidance share one merge policy.
- Expected conflicts are explicit data that people and agents can handle safely.
- CRDT evolution can focus on live and offline replica convergence.

### Negative

- Three-way merge and CRDT reconciliation remain two systems to test.
- Field-specific array and extension policies require disciplined schema work.
- A high-quality visual resolver is more work than a textual merge driver.

## Alternatives rejected

- **Use Yjs to merge canonical JSON snapshots:** snapshots do not retain the
  causal information required for a meaningful CRDT merge.
- **Use ordinary line-based Git merge only:** array movement and nested graph
  edits produce noisy conflicts and cannot validate graph invariants.
- **Embed conflict markers in the document:** the result is invalid JSON and
  cannot be safely opened by normal tooling.
- **Always choose last writer or delete-wins:** deterministic data loss is still
  data loss and should be reviewable in source-control workflows.
- **Infer node identity from values, positions, or nearby topology:** the result
  is probabilistic, unstable under layout changes, and ambiguous for repeated or
  symmetric structures. Stable IDs keep the normal merge deterministic.
- **Require a hosted merger:** it conflicts with local portability and is not
  necessary for three-way merges when Git supplies the ancestor.
