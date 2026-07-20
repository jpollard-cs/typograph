# Three-way merge UAT lab

This fixture set models two people editing the same Northstar Commerce diagram
while offline. The common ancestor has exactly 20 nodes, 22 edges, rich Markdown,
a Mermaid block, a data chart, custom node types, a template, extension data, and
a locked type dependency.

The lab provides both outcomes a three-way merge can have:

- `automatic/` contains substantial compatible changes and produces a new merged
  document.
- `conflicts/` starts with those same changes, adds intentional collisions, exits
  `1`, creates no document, and can create a data-only review report.

## Files

| File                                     | Role                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `base.typograph.json`                    | The shared 20-node ancestor both editors began with.                                             |
| `automatic/offline-ada.typograph.json`   | Ada's compatible reliability and fraud-screening changes.                                        |
| `automatic/offline-grace.typograph.json` | Grace's compatible operability and returns changes. Its node and edge arrays are also reordered. |
| `conflicts/offline-ada.typograph.json`   | Ada's compatible work plus one side of every intentional conflict.                               |
| `conflicts/offline-grace.typograph.json` | Grace's compatible work plus the other side of every intentional conflict.                       |

The committed JSON is generated deterministically by `generate-fixtures.mjs`.
Run `node examples/merge-uat/generate-fixtures.mjs` after deliberately changing
the scenario, then run its focused test before committing regenerated files.

## Run the unpublished CLI

From the repository root, install exactly the lockfile and build the CLI plus its
browser runtimes:

```bash
pnpm install --frozen-lockfile
pnpm run build:cli:local
pnpm cli:local --version
pnpm cli:local --help
```

`pnpm cli:local` executes `packages/cli/dist/typograph.js`. It tests the built
artifact rather than importing TypeScript source. Rebuild after changing CLI or
browser-runtime code. For commands whose nonzero exit status is expected, invoke
the same artifact with `node` directly so pnpm does not add an `ELIFECYCLE`
message:

```bash
CLI=packages/cli/dist/typograph.js
OUT="$(mktemp -d /tmp/typograph-merge-uat.XXXXXX)"
```

Every CLI output is create-only. Use a fresh `OUT` directory for a repeat run.

## Inspect the common ancestor

Validate the document, then edit a disposable copy in the packaged local editor:

```bash
node "$CLI" validate examples/merge-uat/base.typograph.json
cp examples/merge-uat/base.typograph.json "$OUT/editor-copy.typograph.json"
node "$CLI" open "$OUT/editor-copy.typograph.json"
```

The editor binds to `127.0.0.1`, opens a session-tokenized browser URL, and saves
only the copied file. Stop the server with `Ctrl-C` after exploring the graph,
Markdown, Mermaid, and data-chart previews.

## Automatic merge

Review each branch semantically. `diff --check` exits `1` because the documents
are intentionally different.

```bash
node "$CLI" diff \
  examples/merge-uat/base.typograph.json \
  examples/merge-uat/automatic/offline-ada.typograph.json

node "$CLI" diff \
  examples/merge-uat/base.typograph.json \
  examples/merge-uat/automatic/offline-grace.typograph.json \
  --check
```

Classify the merge without writing, then create and validate the result:

```bash
node "$CLI" merge \
  --base examples/merge-uat/base.typograph.json \
  --ours examples/merge-uat/automatic/offline-ada.typograph.json \
  --theirs examples/merge-uat/automatic/offline-grace.typograph.json \
  --check

node "$CLI" merge \
  --base examples/merge-uat/base.typograph.json \
  --ours examples/merge-uat/automatic/offline-ada.typograph.json \
  --theirs examples/merge-uat/automatic/offline-grace.typograph.json \
  --output "$OUT/automatic-merged.typograph.json" \
  --report "$OUT/automatic-review.json"

node "$CLI" validate "$OUT/automatic-merged.typograph.json"
node "$CLI" open "$OUT/automatic-merged.typograph.json"
```

Expected result:

- exit `0` and a canonical 21-node document;
- Ada's fraud service and Grace's returns service are present;
- the retired legacy reports node is absent;
- both non-overlapping edits to the order-service Markdown are present;
- type-definition, template, extension, and dependency changes are combined;
- no automatic review report is created; and
- a notice identifies the equivalent `orders-analytics-*` edges added under
  different IDs.

## Conflict report

The conflict pair is individually valid, but combining it requires review:

```bash
node "$CLI" merge \
  --base examples/merge-uat/base.typograph.json \
  --ours examples/merge-uat/conflicts/offline-ada.typograph.json \
  --theirs examples/merge-uat/conflicts/offline-grace.typograph.json \
  --check
```

Expected result: exit `1`, `Merge needs review: 12 conflicts`, and no file write.
Now request both an output and a report to verify the fail-closed write behavior:

```bash
node "$CLI" merge \
  --base examples/merge-uat/base.typograph.json \
  --ours examples/merge-uat/conflicts/offline-ada.typograph.json \
  --theirs examples/merge-uat/conflicts/offline-grace.typograph.json \
  --output "$OUT/should-not-exist.typograph.json" \
  --report "$OUT/conflict-review.json"

test ! -e "$OUT/should-not-exist.typograph.json"
jq '.inputs' "$OUT/conflict-review.json"
jq '.result.conflicts | map({id, kind, path, message, resolutions})' \
  "$OUT/conflict-review.json"
```

The report should contain these review cases:

| Kind            | Path or entity                    | What collided                                                               |
| --------------- | --------------------------------- | --------------------------------------------------------------------------- |
| `layout`        | `/snapshot/nodes`                 | Seven corresponding nodes were substantially repositioned by both branches. |
| `value`         | `/configuration/layout/direction` | Ada chose down; Grace chose left.                                           |
| `ordered-array` | `/configuration/quickActionTypes` | Both changed menu order and membership.                                     |
| `ordered-array` | Extension reviewers               | Both changed reviewer order and membership.                                 |
| `topology`      | `gateway-orders` endpoints        | Both rewired a different endpoint of one edge.                              |
| `markdown`      | Order-service description         | Both replaced the same status line.                                         |
| `value`         | Payment-service label             | Both renamed the same node differently.                                     |
| `entity`        | `legacy-reports`                  | Ada deleted it while Grace edited it.                                       |
| `entity`        | `checkout-policy`                 | Both added different nodes with the same stable ID.                         |
| `entity`        | `@acme/platform-types`            | Both changed one atomic dependency lock differently.                        |
| `invariant`     | `audit-legacy` target             | The combined candidate has an edge to Ada's deleted node.                   |
| `invariant`     | Analytics and audit services      | Independent edges combine into a forbidden cycle.                           |

The review report includes absolute input paths and SHA-256 digests of the exact
source bytes. Its candidate intentionally prefers ours at unresolved choices; it
is evidence for review, not an accepted merged document.

## Current review boundary

Version 0.1 classifies conflicts and emits the typed, resumable report, but it
does not yet apply chosen resolutions or provide the planned guided visual merge
UI. Resolve the source branches deliberately, rerun the merge until it exits `0`,
and accept only the newly written canonical document.

## Automated fixture check

```bash
pnpm exec vitest run src/cli/__tests__/mergeUatFixtures.test.ts
```

The test enforces the 20-node ancestor, the automatic merged intent, and the full
conflict-kind taxonomy so future merge changes cannot silently weaken this lab.
