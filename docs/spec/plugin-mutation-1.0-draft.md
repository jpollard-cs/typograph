<!-- SPDX-License-Identifier: Apache-2.0 -->

# Typograph plugin mutation protocol 1.0

- Status: Design draft; not yet a public SDK contract
- Planned package: `@typograph/plugin-sdk`
- Related decision: `docs/adr/0002-licensing-extension-and-portability-boundaries.md`

## Purpose

This protocol gives independently distributed plugins a merge-compliant way to
request document changes without exposing mutable stores or domain entities.
The current in-process TypeScript registry is internal and is not this protocol.
Plugins may provide lifecycle hooks through an explicitly installed runtime;
hook code is never embedded in a portable document.

## Core rule

A plugin MUST NOT mutate a document, graph state, entity, CRDT collection, or
repository directly. The host supplies an immutable projection for reading and
an asynchronous command port for mutation.

The host validates command DTOs at the boundary, authorizes capabilities,
executes an explicit aggregate use case, validates invariants, persists the
accepted change, and then returns a result.

## Command envelope

Every request carries these required values:

- protocol version;
- unique command ID;
- plugin ID;
- document revision or other explicit precondition;
- one discriminated command payload; and
- the capability being exercised.

Commands model separate intent. Create, update, move, reparent, and delete are
different commands; a generic upsert is not part of the protocol. A transaction
command MAY group commands that must succeed or fail atomically.

The result is one of:

- `accepted`, with the new semantic revision, generated entity IDs, and accepted
  domain events; or
- `rejected`, with typed authorization, validation, conflict, or invariant
  errors.

Expected rejection MUST be data. A plugin cannot infer success from a missing
exception.

## Capabilities

Capabilities are narrow and explicit, for example:

- read a document projection;
- create or update core nodes;
- create or update core edges;
- request layout through a host layout use case; or
- mutate the plugin's own extension namespace.

A plugin MUST NOT receive ambient file-system, network, credential, DOM, or
repository access merely because it can request document mutations. Runtime
sandboxing and capability transport are host concerns in addition to this data
contract.

## Artifact identity and trust

A declared plugin ID is a namespace claim, not verified identity. The future
package host must bind a plugin to all of the following before execution:

- an exact version and content digest recorded in a project or user lock;
- signed publication provenance tied to an allowed publisher identity, source
  repository, and release workflow;
- a reviewed capability manifest; and
- an explicit user or workspace trust policy.

OIDC-backed Sigstore evidence is the preferred provenance mechanism where the
distribution channel supports it. Verification policy, trusted publisher
identities, key or workflow rotation, revocation, and explicit upgrades remain
host configuration. A portable document MUST NOT carry or change that trust
policy and MUST NOT trigger package installation.

A valid signature establishes who published exact bytes; it does not establish
that the bytes are safe. Runtime capability enforcement, process or realm
isolation, resource limits, review, and supply-chain monitoring remain separate
controls. Version 0.1 does not load independently distributed runtime plugins.

## Lifecycle hooks

An installed plugin MAY declare lifecycle hooks in its signed or otherwise
trusted package manifest. Documents, extension values, merge policies, and merge
reports MUST NOT declare executable hooks or cause a hook package to be fetched.

The host may support these phases:

- `onInstall` and `onUninstall` for explicit package-management operations;
- `onActivate` and `onDeactivate` for a host-controlled plugin session;
- `onDocumentOpened` and `onDocumentClosing` for an already activated plugin;
- `validateCommand` for read-only preflight advice or a typed veto before a
  command is accepted; and
- `onEventsCommitted` for asynchronous reactions after an accepted transaction
  is durable.

Preflight hooks receive immutable context and MUST NOT mutate state or perform
external side effects. They return an allow decision, typed rejection, or
advisory diagnostics as data. Core aggregate invariants remain authoritative;
plugins cannot weaken them.

Post-commit hooks MAY request a new command through the host port. They cannot
rewrite the transaction that triggered them. Every hook invocation carries an
invocation ID, causation command ID, plugin ID, document revision, cancellation
signal, and execution mode. A plugin SHOULD ignore its own resulting events by
default. The host MUST bound causal-chain depth so mutually reactive plugins
cannot create an infinite command loop.

Hook execution has explicit time, memory, concurrency, and capability limits.
External side effects require a separate capability and belong after commit. A
host that retries side-effecting hooks supplies a stable idempotency key and a
durable delivery record. Hook failure after commit is reported as data and MUST
NOT roll back an already durable document transaction.

Diff, merge classification, invariant validation, semantic-journal replay, and
document preview run in a non-live execution mode and MUST NOT invoke lifecycle
hooks. Opening a document invokes `onDocumentOpened` only for plugins the user or
workspace has already installed, trusted, enabled, and authorized for that
document.

## Core graph mutations

Core entity mutations use host-defined commands and stable IDs. The host owns ID
generation unless a command type explicitly accepts an externally stable key.
Plugins MUST NOT identify nodes by proximity, labels, or array index.

Layout is an explicit aggregate operation. A plugin that lays out several nodes
submits one layout transaction or one set-layout command so event journals and
merge reports can preserve that intent.

## Extension state

Custom durable state lives only at `extensions[pluginId]` and remains JSON data.
The plugin declares its extension schema version and validates every requested
state change before the host commits it.

The baseline merge behavior is recursive objects plus ordered arrays. A plugin
may publish a separate data-only merge descriptor with strategies drawn from a
closed host vocabulary:

- `atomic`;
- `recursive-map`;
- `keyed-collection` with a required stable key;
- `ordered-list`; and
- `unordered-scalar-set`.

For example:

```json
{
  "kind": "typograph.extension-merge-policy",
  "schemaVersion": "1.0.0",
  "extensionId": "@acme/review-status",
  "root": {
    "strategy": "recursive-map",
    "properties": {
      "reviews": {
        "strategy": "keyed-collection",
        "key": "id",
        "items": { "strategy": "recursive-map" }
      },
      "displayOrder": { "strategy": "ordered-list" }
    }
  }
}
```

The descriptor MUST NOT contain code, URLs, hooks, or module entrypoints. The
host validates and interprets it. A document cannot cause the host to fetch or
trust a descriptor.

## Events and replay

Accepted commands SHOULD emit complete semantic events carrying command ID,
plugin ID as actor, base revision, resulting revision, transaction ID when
applicable, and the accepted payload. Rejected commands MUST NOT appear as
accepted events.

Events improve audit and merge explanation. The materialized portable document
remains authoritative unless a journal replay from a known base exactly matches
its digest.

## Compliance tests

The future SDK compatibility kit will require a stateful plugin to demonstrate:

1. boundary-schema validation for every command and result;
2. no mutation through the read projection;
3. stable IDs for keyed extension records;
4. deterministic merge descriptors;
5. preservation of unknown compatible fields;
6. correct create/update/delete and stale-revision rejection;
7. aggregate invariant preservation;
8. deterministic three-way merge fixtures; and
9. exact event-replay digest checks when journaling is claimed.

Plugin-specific conflict presentation MAY enhance a trusted installed UI, but a
generic host MUST be able to classify and resolve the data without executing the
plugin.
