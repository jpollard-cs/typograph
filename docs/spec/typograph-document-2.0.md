<!-- SPDX-License-Identifier: Apache-2.0 -->

# Typograph portable document specification 2.0

- Status: Candidate specification
- Document kind: `typograph.document`
- Supported schema line: `2.x`
- Machine schema: `packages/cli/schema/typograph-document.schema.json`

## Scope

This specification defines the semantic meaning of a portable Typograph
document. A conforming consumer MUST first validate the JSON structure against a
compatible schema and MUST then enforce the semantic invariants below.

Portable documents contain data only. They MUST NOT contain executable plugin
hooks, scripts, remote modules, or lifecycle commands.

## Root contract

The root MUST be a JSON object whose `kind` is `typograph.document`. The
`schemaVersion` major version determines compatibility. A consumer that does not
support that major version MUST reject the document rather than partially
interpret it.

`createdWith` records the runtime that created the canonical envelope.
`minimumRuntimeVersion`, when present, is a compatibility requirement rather
than a request to download or execute another runtime.

Version 2 does not define a document identity field. A caller performing a
three-way merge MUST establish ancestry out of band, normally through source
control. A later additive field or schema version may introduce explicit
identity, but implementations MUST NOT infer identity from the title or file
name.

## Entity identity

Nodes and edges are entities.

- Every node ID MUST be a non-empty string and MUST be unique within its graph
  state.
- Every edge ID MUST be a non-empty string and MUST be unique within its graph
  state.
- IDs MUST remain stable when an entity is renamed, moved, restyled, reparented,
  or otherwise edited.
- Two entities MAY have identical values and topology while retaining distinct
  identities.
- A consumer MUST NOT infer entity identity from array index, spatial proximity,
  labels, content similarity, or neighboring nodes.

Node and edge arrays are identity collections. Their array order is not entity
identity and MUST NOT be used to pair entities across document versions.

## Value boundaries

The following structures are values within their owning entity:

- a node `position` is one atomic two-dimensional value;
- an edge endpoint tuple consists of `source`, `target`, `sourceHandle`, and
  `targetHandle`;
- a type dependency entry is one atomic lock value identified by its `id`;
- node labels, data fields, styles, and configuration fields are values unless a
  more specific rule applies.

Changing a value does not change the identity of its owning entity.

## References and graph invariants

For every graph state in `snapshot` and `templates`:

- each edge source and target MUST reference a node in that graph state;
- each `parentId` MUST reference a node in that graph state;
- containment references MUST NOT form a cycle;
- containment depth MUST NOT exceed the configured maximum when one is active;
- directed edges MUST NOT form a cycle when `allowCycles` is `false`.

Schema-valid JSON that violates one of these rules is not a valid Typograph
aggregate and MUST NOT be committed by a conforming editor or merger.

## Collection semantics

| Path pattern                     | Identity key | Ordering semantics                        |
| -------------------------------- | ------------ | ----------------------------------------- |
| `snapshot.nodes`                 | `id`         | Identity collection; order is nonsemantic |
| `snapshot.edges`                 | `id`         | Identity collection; order is nonsemantic |
| `templates.*.nodes`              | `id`         | Identity collection; order is nonsemantic |
| `templates.*.edges`              | `id`         | Identity collection; order is nonsemantic |
| `configuration.nodeTypes`        | `type`       | Keyed definitions; order is nonsemantic   |
| `typeDependencies`               | `id`         | Atomic locks; order is nonsemantic        |
| `configuration.quickActionTypes` | none         | Ordered value list                        |
| all other arrays without a rule  | none         | Ordered value list                        |

An implementation MAY retain a stable presentation order for identity
collections. It MUST NOT report a semantic change solely because such a
collection was reordered.

## Extensions and unknown fields

Extension keys MUST satisfy the canonical extension-ID schema. Extension values
are JSON data owned by that namespace.

A compatible consumer MUST preserve unknown fields accepted by the machine
schema while reading, editing, and writing a supported schema major. Unknown
members of a closed schema object are invalid rather than extension data.
Unknown objects retain recursive object semantics. Unknown arrays retain
ordered-list semantics unless a separately trusted, versioned, data-only merge
descriptor supplies a narrower rule.

An extension value MUST NOT alter the meaning of core node IDs, edge IDs, or
core references. A plugin that needs to mutate core graph state uses the host
command protocol rather than shadowing core state inside its extension value.

## Canonical serialization

Canonical serialization MUST:

1. emit UTF-8 JSON;
2. sort object keys by ascending UTF-16 code units at every depth;
3. preserve array order;
4. use two-space indentation; and
5. end with one newline.

Canonical serialization makes textual review stable. It does not replace the
semantic identity and merge rules in this specification.
