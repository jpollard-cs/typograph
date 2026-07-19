<!-- SPDX-License-Identifier: Apache-2.0 -->

# Typograph semantic merge specification 1.0

- Status: Candidate specification
- Applies to: `typograph.document` schema `2.x`
- Decision record: `docs/adr/0003-semantic-document-merge-and-conflict-resolution.md`

## Conformance

A conforming merger accepts `base`, `ours`, and `theirs` as distinct named
inputs. It MUST validate each input structurally and semantically before
merging. Invalid inputs produce `rejected`; they are not ordinary conflicts.

Because document schema 2 has no identity field, the caller MUST establish that
`base` is an ancestor of both branches. The merger MUST NOT guess ancestry from
content similarity.

## Equality and absence

JSON values are deeply equal when scalars are equal, arrays contain deeply equal
values in the same order, and objects contain the same key/value pairs without
regard to object-key order. A missing object member is distinct from a member
whose value is `null`.

For each value, the baseline three-way rules are:

1. If ours equals theirs, select that value.
2. If ours equals base, select theirs.
3. If theirs equals base, select ours.
4. Otherwise apply the path-specific rule below.

## Paths

Diffs and conflicts use escaped JSON Pointer syntax. Identity collections use a
virtual entity-ID segment rather than an array index. For example,
`/snapshot/nodes/api/label` identifies the label of node `api` regardless of its
array position. The empty string identifies the document root, as specified by
RFC 6901.

## Path-specific merge rules

| Value                                 | Rule                                                  |
| ------------------------------------- | ----------------------------------------------------- |
| JSON object                           | Recursively merge members                             |
| node or edge collection               | Match entities by stable ID                           |
| node type collection                  | Match definitions by `type`                           |
| type dependency collection            | Match by ID; each complete lock entry is atomic       |
| node position                         | Treat `{x, y}` as one atomic value                    |
| edge endpoint tuple                   | Treat source, target, and handles as one atomic value |
| node Markdown                         | Line-preserving three-way text merge                  |
| ordered or otherwise undeclared array | Conflict when both branches changed it differently    |
| unknown extension object              | Recursively merge members                             |
| unknown extension array               | Ordered-array rule                                    |

The merger MUST NOT average positions. It MUST NOT combine the version from one
dependency lock entry with the integrity digest from another.

## Node Markdown

The core Markdown paths are `data.description` and `data.doc.markdown` on nodes
in the main snapshot and in template graph states. After the baseline equality
rules, a merger splits these strings into lines while retaining each line
ending, then performs a three-way text merge against the common base.

Changes separated by unchanged lines merge automatically. This includes edits
to distinct paragraphs and distinct fenced code or visualization blocks. The
result preserves compatible LF or CRLF input and does not add conflict markers.

An overlapping text region produces one `markdown` conflict containing the
base, ours, and theirs hunks. Each hunk records `startLine` as a one-based line
number, `lineCount`, and exact `text`. A zero-length hunk describes an insertion
point. The unresolved candidate uses our hunk while retaining every compatible
change already accepted from either branch.

Line merge is deliberately conservative. Adjacent edits with no unchanged line
between them may require review even when a human could combine them. A merger
MUST bound text size and comparison work. When those bounds are exceeded, the
path falls back to an ordinary whole-value conflict rather than attempting an
unbounded text comparison.

## Entity collections

For a keyed entity:

- a unique addition is retained;
- identical additions of the same ID are retained once;
- different additions of the same ID conflict;
- deletion against an unchanged entity applies the deletion;
- deletion against an edited entity conflicts;
- independent fields of an existing entity merge recursively, subject to atomic
  value boundaries;
- parallel edges with different IDs remain distinct entities.

Output collection order is deterministic: retained base entities first in base
order, then unique additions in ours order, then unique additions in theirs
order. Reordering an identity collection alone is not a semantic change.

## Conflict candidate

Expected conflicts produce `needs-review` with a schema-valid candidate and a
separate conflict list. The deterministic unresolved choice is ours. A consumer
MUST treat that choice as a preview, not an accepted resolution.

If recursively combined values fail the document schema, the review candidate
falls back to the validated ours document and the result records invariant
conflicts and a fallback notice. A merger MUST NOT write a document for a
`needs-review` or `rejected` result.

Every automatic candidate is revalidated against references, containment,
configured graph constraints, and schema rules. Combination-induced invariant
violations become conflicts.

## Layout grouping

When both branches changed a substantial corresponding set of node positions,
the merger SHOULD report one layout conflict group rather than one conflict per
coordinate. The group offers ours, theirs, recompute, or manual resolution. The
threshold MUST be deterministic and exposed by the implementation.

Positions changed on only one branch still merge automatically.

## Results

The result is exactly one of:

- `merged`: contains the validated merged document and notices;
- `needs-review`: contains a candidate, conflicts, and notices; or
- `rejected`: contains boundary or operational errors.

Conflict IDs and result ordering MUST be deterministic for equal inputs. A
conflict records its path, kind, message, available resolutions, and the values
needed by that conflict kind. Absence is represented explicitly rather than by
omitting a required report field.

## Diff

Semantic diff uses the same identity and atomic-value policies as merge. It
reports `added`, `removed`, and `changed` values by virtual path. Reordering a
keyed identity collection alone produces no change.

## Optional semantic journals

A semantic operation journal MAY improve explanations and preserve transaction
intent. A merger may use it only after replay from the declared base reproduces
the corresponding materialized branch digest exactly. Missing or inconsistent
journals fall back to the snapshot algorithm without weakening validation.

## Extension merge descriptors

The baseline merger uses recursive objects and ordered arrays for unknown
extension data. A future conforming host MAY accept a separately trusted,
versioned, data-only merge descriptor defined by the plugin protocol. Portable
documents and merge reports MUST NOT carry executable resolver code.

## CLI review report

When a CLI merge needs review, a requested report has this data-only envelope:

```ts
interface MergeReviewReport {
  kind: 'typograph.merge-report'
  schemaVersion: '1.0.0'
  createdWith: ExactSemanticVersion
  inputs: Record<'base' | 'ours' | 'theirs', { filePath: string; sha256: string }>
  result: Extract<MergeDocumentResult, { status: 'needs-review' }>
}
```

Each digest is lowercase hexadecimal SHA-256 over the exact input file bytes.
The report is evidence and resumable review data, not an accepted document. A
consumer MUST revalidate the candidate and all chosen resolutions before writing
a document. Opening the report MUST NOT fetch or execute plugins.

## Security limits

Adapters MUST bound input bytes, JSON depth, JSON value count, entity count, and
conflict count. A combined candidate MUST satisfy the same JSON depth, value,
and entity limits as an input document. Limit failures produce `rejected`.
Opening a document or merge report MUST NOT install, fetch, or execute a plugin.
