# ADR 0001: Portable Documents, Versioned Runtime, and CLI

- Status: Accepted
- Date: 2026-07-17

## Context

Typograph is local-first. A diagram's durable value is its data, not access to a
hosted account or a particular deployment of the editor. Users must be able to
keep diagrams in source control, open them with a known Typograph release, and
share a viewable artifact that does not depend on typograph.dev remaining
available.

The landing page already promises both of these workflows:

```text
npx typograph open my-diagram.json
typograph eject my-diagram.json
```

The repository contains early CLI and HTML export implementations, but they are
not yet a public contract. In particular, the CLI is not packaged, document
versions do not select explicit migrations, invalid input can become an empty
default document, and HTML export includes the full application plus external
assets.

This decision defines the product and compatibility boundaries for the first
production-ready CLI. A future cloud service is out of scope.

## Decision

### Three artifacts, one document contract

Typograph will have three distinct artifacts:

| Artifact              | Purpose                                                       | Version behavior                                                  |
| --------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------- |
| `*.typograph.json`    | Canonical, source-controlled diagram data                     | Versioned by `schemaVersion`                                      |
| Typograph CLI package | Local editor, viewer, validation, migration, and export tools | Pins one browser runtime to the package version                   |
| `*.html`              | Ejected, read-only, offline diagram                           | Permanently embeds the ejecting CLI's viewer runtime and document |

The website is the latest reader and editor for the same document contract. It
must read files in the browser without uploading or retaining them on a server.

### Document contract

The first canonical schema implementing this ADR is `2.0.0` and uses:

```json
{
  "kind": "typograph.document",
  "schemaVersion": "2.0.0",
  "createdWith": "1.4.2",
  "snapshot": {
    "nodes": [],
    "edges": []
  },
  "configuration": {},
  "extensions": {}
}
```

Existing `orchestrator.graph` documents and their `version` field remain accepted
inputs and migrate explicitly to the new contract. Version `2.0.0` acknowledges
that changing the document kind and excluding session events from canonical saves
are major format changes from the checked-in 1.x documents.

The fields have separate responsibilities:

- `schemaVersion` is the compatibility contract for persisted data.
- The CLI package version is the implementation and bundled runtime version.
- `createdWith` is advisory diagnostic metadata and never gates an ordinary read.
- `minimumRuntimeVersion` may be emitted only when a document uses a capability
  that cannot be represented safely by earlier runtimes.
- `extensions` is the namespaced home for plugin-owned document data.

Schema versions follow semantic versioning:

- Major changes may be incompatible. An unsupported newer major must fail with a
  useful error and must never mutate or replace the source document.
- Minor changes are additive. Readers preserve fields they do not understand.
- Patch changes clarify validation or migration behavior without changing the
  represented data model.

One TypeScript schema implementation will be authoritative. JSON Schema and
published type declarations will be generated from it and checked in CI.
Parsers must preserve unknown fields within a supported schema major.

### Canonical source-control representation

Normal saves contain the materialized graph, durable configuration, custom types,
templates, metadata, and extension data. They do not contain session undo/redo
events. Event history remains browser-local and may be included only through an
explicit archival export.

Canonical serialization uses UTF-8, LF line endings, two-space indentation, a
trailing newline, and deterministic object-key ordering. It preserves array order
where order can affect semantics or rendering. It does not add timestamps or
other nondeterministic values during formatting.

`.typograph.json` is the recommended extension. The CLI continues to accept
plain `.json` files when their content identifies a Typograph document.

### Migration behavior

Migrations form an ordered registry keyed by source schema version. Opening a
document performs validation and migration in memory. The source file changes
only after an explicit editor save or a command using `--write`.

Every migration must be deterministic, idempotent, and covered by checked-in
fixtures. Validation and migration failures return nonzero CLI exit codes with a
field-level diagnostic. They must never fall back to a blank document.

Once a schema version has shipped, at least one compatibility fixture for it is
retained permanently. New runtimes read all earlier public schema versions unless
a future ADR documents a retirement policy.

### CLI distribution

The public npm package includes:

- A bundled Node.js CLI entry point.
- Prebuilt editor and viewer assets.
- The document schema, canonical serializer, validator, and migrations.
- The standalone viewer shell used by `eject`.

The CLI does not download a runtime when a command starts. Installing an exact CLI
version installs the corresponding browser runtime:

```bash
npm install --save-dev --save-exact @typograph/cli@1.4.2
npx typograph open architecture.typograph.json
```

A one-shot invocation can select the package version explicitly:

```bash
npx --package=@typograph/cli@1.4.2 typograph open architecture.typograph.json
```

The preferred distribution name is `@typograph/cli`, exposing a `typograph`
binary. The unscoped npm package `typograph` is currently owned by an unrelated
project, so landing-page examples must not rely on it unless ownership is
legitimately transferred. An unscoped package may later be a signed alias, but it
must not become a second implementation.

The first public command surface is:

```text
typograph new <file>
typograph open <file> [--readonly] [--no-open] [--port <port>]
typograph view <file> [--no-open] [--port <port>]
typograph validate <file> [--json]
typograph format <file> (--check | --write)
typograph migrate <file> [--to <schema-version>] [--write]
typograph eject <file> [-o <file>] [--inline-assets] [--strict-portable]
```

`view` is a read-only form of `open`. `eject` specifically means embedding the
installed CLI package's viewer runtime and the document into one immutable HTML
file. Other transforms may remain under `export`, but HTML export is an alias for
`eject`, not a separate implementation.

### Local editor server

`open` starts the packaged browser editor on a local HTTP server. Its defaults are
part of the security boundary:

- Bind only to `127.0.0.1` on a random available port. V1 has no public-network
  bind option.
- Expose only the selected document and packaged static assets, never a general
  filesystem server.
- Resolve and validate real paths so traversal and symlink tricks cannot escape
  the allowed file boundary.
- Use an unguessable per-process session token. Put it in the browser URL fragment
  so it is not sent in the initial request or server logs, then require it on
  write requests.
- Enforce expected `Host`, `Origin`, method, content type, and body-size limits.
  Do not enable CORS.
- Validate the complete document before writing and use an atomic temporary-file
  replacement.
- Omit write endpoints entirely in read-only mode.
- Send no telemetry and make no runtime network request.

The browser UI may save back through this narrow API. It may also download a copy
through normal browser file APIs.

### Standalone HTML ejection

The ejected artifact uses a dedicated viewer entry point, not the full editor. It
is read-only, opens directly from `file://`, and offers a download of its canonical
JSON source.

The generated file must:

- Contain minified viewer JavaScript, styles, icons, fonts, and document data.
- Require no network access for Typograph-owned runtime assets.
- Ignore IndexedDB, local storage, service workers, and landing-page routing.
- Embed data as non-executable content and escape HTML parser-sensitive values,
  including `<`, U+2028, and U+2029. It must not replace a JavaScript identifier
  with raw JSON.
- Include the runtime version, schema version, and a SHA-256 source digest as
  metadata.
- Be deterministic by default. A generation timestamp is opt-in metadata.

Remote media referenced by document content is not fetched implicitly. With
`--inline-assets`, the CLI may fetch and embed supported media using strict type,
size, redirect, and address checks. `--strict-portable` fails if any external
resource remains. Private and loopback network targets are denied by default.

Automated tests must eject a document containing hostile strings such as a closing
script tag, open the result in a real browser, verify the exact graph, and assert
that strict-portable output performs zero network requests.

### Package and release security

The release package will minimize its install-time attack surface:

- Bundle the CLI and runtime so production dependencies are minimal.
- Include no lifecycle or postinstall scripts.
- Publish from GitHub Actions through npm trusted publishing with OIDC and npm
  provenance, without a long-lived publish token.
- Inspect and smoke-test the exact `npm pack` tarball before publishing it.
- Run tests, dependency review, Socket analysis, lockfile audit, signature audit,
  secret scanning, and license checks in release CI.
- Produce an SBOM plus checksums and attestations for release artifacts.
- Pin third-party GitHub Actions to immutable commit SHAs.

Publishing is blocked unless the package identity, npm organization ownership,
required branch protections, and recovery access are documented for maintainers.

## Implementation boundaries

Code may initially remain in one repository and publish as one package, but it
must maintain three internal dependency directions:

```text
document contract and migrations
        ^
        |
browser editor and standalone viewer
        ^
        |
CLI server, commands, and distribution packaging
```

The document layer is browser- and Node-compatible and imports neither UI nor
filesystem code. Browser code does not import Node built-ins. CLI configuration
and filesystem handling do not leak into browser bundles.

Implementation proceeds in this order:

1. Establish the canonical schema, serializer, fixtures, and migration registry.
2. Build an isolated viewer and hardened standalone data envelope.
3. Package the editor assets and implement the loopback CLI server.
4. Implement commands and end-to-end tests from the packed npm tarball.
5. Add trusted release automation and update public documentation.

## Release gates

The landing-page CLI and eject promises are considered shipped only when:

- An exact installed CLI version can create, open, edit, save, validate, format,
  migrate, and eject a fixture document without internet access.
- A newer runtime opens every retained legacy fixture without data loss.
- Unsupported or malformed input fails without changing the source file.
- An ejected HTML file opens offline in current Chromium, Firefox, and WebKit.
- Strict-portable HTML makes zero network requests and safely renders adversarial
  document content.
- The packed npm artifact passes smoke tests and release security checks.

## Consequences

Users can commit small data files while choosing when to upgrade the tool that
edits them. Ejected files remain useful even if the website changes or disappears.
Runtime releases and schema evolution can move independently.

This requires permanent compatibility fixtures, disciplined migration work, a
separate viewer build, and security-sensitive local server code. Excluding event
history from normal saves changes the current event-sourced export behavior, so
the editor must preserve undo history separately and communicate archival export
clearly.

## Alternatives rejected

- Website-only viewing: it does not provide version pinning or durable offline use.
- Downloading a selected runtime when the CLI starts: it adds cache, availability,
  and supply-chain failure modes to ordinary local use.
- Embedding the full editor in every HTML export: it increases size and couples a
  supposedly immutable artifact to persistence and editing behavior.
- Keeping undo events in canonical source files: it makes reviews noisy and turns
  transient editing history into a compatibility burden.
- Silently repairing invalid documents: it can disguise corruption as successful
  migration and cause data loss.
