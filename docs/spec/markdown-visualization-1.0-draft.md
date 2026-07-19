<!-- SPDX-License-Identifier: Apache-2.0 -->

# Typograph Markdown visualization protocol 1.0

- Status: Internal 0.1 contract and public SDK design draft
- First implementation: built-in data-chart visualization
- Related protocol: `docs/spec/plugin-mutation-1.0-draft.md`

## Purpose

This protocol lets an installed Typograph runtime render a validated data block
inside Markdown without placing executable code, package locations, or trust
decisions in a portable document. The host owns the extension points. A plugin
contributes a decoder and a renderer for a namespaced fenced-code language.

The current TypeScript registry is internal. Its behavior is the compatibility
target for a future separately distributed plugin SDK, not a promise that 0.1
loads third-party packages.

## Document syntax

A visualization is ordinary Markdown fenced code. Its info string identifies
the installed contribution and its body is the contribution's portable input.
The built-in chart uses `typograph-chart` and strict JSON:

````markdown
```typograph-chart
{
  "version": "1.0",
  "type": "bar",
  "title": "Deployments",
  "description": "Successful deployments by environment.",
  "axes": {
    "x": { "label": "Week" },
    "y": { "label": "Deployments" }
  },
  "labels": ["Week 1", "Week 2"],
  "series": [
    { "id": "production", "label": "Production", "values": [12, 18] },
    { "id": "staging", "label": "Staging", "values": [20, 24] }
  ]
}
```
````

An unavailable language remains readable as fenced source. A document MUST NOT
declare a module entrypoint, package URL, script, lifecycle hook, or registry
priority.

## Registration and ownership

Every contribution declares:

- a stable plugin ID;
- a human-readable label;
- one or more normalized fenced-code languages;
- a synchronous data decoder; and
- a lazy renderer loader supplied by the installed host runtime.

Plugin IDs and languages are unique within one runtime. Registration validates
the complete contribution before changing the registry. Duplicate IDs or
language claims return typed conflicts; registration does not overwrite an
existing contribution or select a winner by load order.

Only plugins already installed, trusted, enabled, and registered by the host can
render. Opening a document MUST NOT fetch a plugin or grant a renderer ambient
network, file-system, credential, repository, or mutation capabilities.

## Decode and render flow

For each recognized fenced block, the host:

1. supplies the source and normalized language to the contribution decoder;
2. receives either a validated model or a typed diagnostic as data;
3. presents a diagnostic in the document when decoding fails;
4. lazy-loads the renderer only after decoding succeeds; and
5. gives the renderer only the validated model and host-owned presentation
   surface.

Expected syntax, schema, invariant, and size failures MUST be data. A renderer
load or render failure is an infrastructure failure and is contained by the
host's visualization error boundary.

Markdown preview, document diff, merge, validation, and ejected viewing are
non-live operations. They MUST NOT invoke plugin lifecycle hooks or submit graph
mutation commands. A future interactive visualization that requests a document
change uses the separate plugin mutation protocol and explicit capabilities.

## Built-in data chart 1.0

The data-chart decoder accepts exact objects with these required fields:

- `version`: `"1.0"`;
- `type`: `"bar"` or `"line"`;
- `title` and `description`;
- `axes.x.label` and `axes.y.label`;
- one or more category `labels`; and
- one or more `series`, each with a stable unique `id`, display `label`, and one
  finite numeric value per category.

Unknown fields are invalid. Version 1.0 has no remote sources, expressions,
arbitrary HTML, callbacks, user-provided colors, animation controls, or mixed
chart types.

The decoder applies these limits before rendering:

| Limit             |  Value |
| ----------------- | -----: |
| Source characters | 65,536 |
| Labels            |     96 |
| Series            |      8 |
| Total bar values  |    240 |
| Total line values |    768 |

The renderer is lazy-loaded, disables chart animation and redundant parsing,
and debounces responsive resizing. It provides HTML series checkboxes, a
keyboard-navigable canvas value cursor, an ARIA live value, theme-owned colors
with non-color line patterns, and an on-demand semantic data table.

`typograph-chart` JSON is Typograph's versioned document contract, not Chart.js
configuration. The built-in host adapter currently renders the validated model
with exact-pinned Chart.js 4.5.1 (MIT). Documents cannot supply Chart.js options
or callbacks, and a future renderer may change without changing compatible
document syntax.

## Portability and compatibility

The fenced JSON remains part of the node's Markdown and therefore travels with
the Typograph document. The website, CLI-served runtime, and ejected HTML use the
same decoder and renderer included by that runtime version. They do not convert
the block to an opaque binary asset.

A future schema version uses a distinct version value and explicit decoder
support. A runtime that does not understand that version reports a diagnostic
and preserves the source. It does not guess at compatibility.

For the current built-in contribution, strict portable ejection embeds the
renderer with the runtime and conservatively rejects URL-like references in any
bundled-document string. This is an offline dependency-closure check, not plugin
publisher verification or code isolation.

When independently distributed runtime plugins are supported, a contribution
qualifies for strict portable ejection only when its exact runtime and assets are
embedded, their locked digests verify, and it requires no network, credential,
or remote-service capability. Otherwise export fails with a diagnostic.

## Golden-path compliance

A visualization contribution should demonstrate:

1. unique stable identity and namespaced languages;
2. boundary validation with strict schema and invariant checks;
3. diagnostics as data with actionable locations or paths;
4. no document-triggered code loading or remote input;
5. no state mutation during preview;
6. explicit resource limits;
7. lazy renderer loading and deterministic cleanup;
8. keyboard and screen-reader access to the represented data; and
9. rendering in the website, CLI runtime, and self-contained viewer without a
   separate implementation.
