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

Custom node types must also be reusable without copying their definitions into
every diagram. Individuals need task-specific defaults, teams need shareable
catalogs in source control, and future plugins need stable semantic identities to
target without turning type definitions into executable code.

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
  "typeDependencies": [
    {
      "id": "@acme/software-architecture",
      "version": "2.1.0",
      "integrity": "sha256-BASE64_DIGEST"
    }
  ],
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
- `typeDependencies` records every external type pack required to interpret the
  document, including its exact version and integrity digest.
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

### Type packs and profiles

A type pack is a shareable, declarative catalog of custom types. It is data, not
an executable plugin:

```json
{
  "kind": "typograph.type-pack",
  "schemaVersion": "1.0.0",
  "id": "@acme/software-architecture",
  "version": "2.1.0",
  "types": [
    {
      "id": "service",
      "label": "Service",
      "traits": ["deployable", "network-target"],
      "propertiesSchema": {},
      "appearance": {}
    }
  ]
}
```

Pack and type IDs are stable and namespaced. A node using the example type stores
`@acme/software-architecture/service`, not an ambiguous local name. Existing
unqualified type IDs migrate to the built-in Typograph namespace or a documented
document-local namespace.

Traits are declarative semantic labels. They let validators, exporters, and
future plugins target capabilities such as `deployable` without enumerating every
pack's type IDs. A type may also provide a JSON Schema for its custom properties.
Neither traits nor property schemas execute code.

A profile is a shareable task configuration that composes type packs with default
themes, layouts, quick actions, validation settings, and recommended plugins:

```json
{
  "kind": "typograph.profile",
  "schemaVersion": "1.0.0",
  "id": "@acme/service-design",
  "version": "1.0.0",
  "typePacks": ["@acme/software-architecture"],
  "defaults": {},
  "suggestedPlugins": []
}
```

Profiles and type packs use `.typograph-profile.json` and
`.typograph-types.json`, respectively. Both have independently versioned schemas
and preserve unknown fields within a supported schema major.

### Configuration and resolution

Configuration is resolved in four layers:

1. Built-in Typograph packs and defaults.
2. User-level installed packs and the user's default profile.
3. Repository `typograph.config.json` and `typograph.lock.json`.
4. Document dependencies and explicit document-local overrides.

Repository configuration uses data-only, schema-versioned specifiers. A
specifier is either a scoped installed artifact ID or a canonical `./` path
contained by the repository:

```json
{
  "kind": "typograph.config",
  "schemaVersion": "1.0.0",
  "typePacks": ["./types/platform.typograph-types.json", "@acme/shared-types"],
  "profiles": ["./profiles/service-design.typograph-profile.json"],
  "defaultProfile": "@acme/service-design"
}
```

The lockfile pins the exact source artifact bytes. Integrity uses an SRI-style
SHA-256 digest of the UTF-8 file as stored, so a content or formatting change is
visible and reviewable:

```json
{
  "kind": "typograph.lock",
  "schemaVersion": "1.0.0",
  "typePacks": [
    {
      "id": "@acme/software-architecture",
      "version": "2.1.0",
      "integrity": "sha256-BASE64_DIGEST",
      "source": "./types/platform.typograph-types.json"
    }
  ],
  "profiles": []
}
```

Absolute paths, parent traversal, backslash path aliases, URLs, and URL lock
sources are rejected. Frozen resolution verifies ID, exact version, integrity,
and source; matching bytes from a different source do not silently satisfy the
lock.

User configuration follows the operating system's standard configuration and
application-data directories. It controls what is available in the editor and
what new documents start with. It must not silently change the meaning or
rendering of an existing document. The initial implementation uses Application
Support on macOS, `XDG_CONFIG_HOME` and `XDG_DATA_HOME` on Linux, and roaming and
local AppData on Windows. Installed artifacts are discovered only under the
Typograph-managed `packs` and `profiles` data directories. A user default profile
is not implicitly applied while reopening an existing repository project.

When a document first uses an external type, it records the pack requirement.
For repository workflows, `typograph.lock.json` records each resolved pack and
profile version, source, and SHA-256 integrity digest. The lockfile is committed
to source control and is authoritative in frozen mode. Resolution fails with a
clear diagnostic on a missing pack, version mismatch, duplicate fully qualified
type ID, or integrity mismatch; it never substitutes a similarly named type.

The initial resolver supports built-ins, relative local files, repository packs,
and explicitly installed user packs. It does not fetch URLs or execute npm
installation. A future registry may distribute signed data archives, but adding a
network source requires a separate security review.

V1 installation is deliberately user-scoped and create-only. It copies the exact
validated artifact bytes into Typograph's operating-system data directory. An
artifact at the same ID and version is a conflict; installation never behaves as
an upsert and never invokes a package manager, lifecycle hook, suggested plugin,
or remote source.

Lock creation and refresh are separate use cases with opposite preconditions.
`types lock create` refuses an existing lockfile. `types lock refresh` requires
one, resolves the current configured artifacts without using the old lock as its
selection answer, and replaces it atomically only when the on-disk integrity still
matches what was read. Missing, conflicting, stale, and unresolved states are
returned as typed failures rather than silently repaired.

Opening an unresolved document preserves every node and renders unknown types
with a generic fallback. Editing type-specific properties is disabled until the
dependency is resolved. Validation reports the unresolved dependency without
rewriting the document.

### Split and bundled portability

Typograph supports two deliberate source layouts:

```text
# One-file distribution
architecture.typograph.json

# Repository project
typograph.config.json
typograph.lock.json
types/platform.typograph-types.json
profiles/service-design.typograph-profile.json
diagrams/architecture.typograph.json
```

A split document references locked packs and remains portable as part of its
repository. `typograph bundle` resolves and embeds the effective type definitions
to create a one-file document. `typograph eject` always embeds the resolved type
definitions in its HTML output.

The website can open a bundled document directly. Split projects require an
explicit folder grant or multi-file selection because a browser cannot read
arbitrary sibling files. No selected file is uploaded.

### Plugin trust boundary

Type packs and profiles cannot contain JavaScript, executable module URLs, or
install hooks. They may declare suggested plugin IDs and compatibility ranges,
but opening a document or applying a profile never installs, enables, or executes
a plugin.

Plugins are separate, versioned executable artifacts with explicit installation,
capability declarations, user approval, and integrity locking. A plugin may bind
to a fully qualified type ID, a pack namespace, or declarative traits. It may add
validators, property editors, actions, renderers, and import/export behavior.

Plugin-owned data lives in namespaced extension fields and is preserved when the
plugin is absent. Missing plugins degrade to core rendering and validation without
discarding data. Including executable plugin code in an ejected artifact is not a
V1 feature and requires a separate decision.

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
typograph bundle <file> [-o <file>] [--frozen-lockfile]
typograph eject <file> [-o <file>] [--inline-assets] [--strict-portable]
typograph render mermaid <file> [-o <file>] [--theme <theme>] [--background <color>] [--scale <factor>] [--browser <path>] [--json]
typograph types validate <file> [--json]
typograph types install <file> [--json]
typograph types lock create [directory] [--no-user] [--json]
typograph types lock refresh [directory] [--no-user] [--json]
typograph types resolve [directory] [--frozen-lockfile] [--no-user] [--json]
typograph profiles validate <file> [--json]
typograph profiles install <file> [--json]
```

`view` is a read-only form of `open`. `eject` specifically means embedding the
installed CLI package's viewer runtime and the document into one immutable HTML
file. Other transforms may remain under `export`, but HTML export is an alias for
`eject`, not a separate implementation.

Listing, removal, project-scoped installation, and profile application remain
later explicit use cases. They must not be approximated through an install
upsert or an option-heavy generic mutation command.

### Mermaid PNG rendering

`render mermaid` is an explicit image-rendering use case, separate from document
mutation and portable HTML ejection. It reads one bounded UTF-8 Mermaid source,
renders it, and creates one PNG without overwriting an existing path. Expected
source, browser, syntax, size, timeout, and output failures use typed `Result`
values; impossible runtime-integrity failures remain loud.

The editor and CLI renderer consume the same browser-safe Mermaid preparation,
ELK registration, diagnostics, SVG sizing, and PNG rasterization modules. This is
an internal source and build boundary, not a separately published package or a
public compatibility surface. Flowcharts default to the bundled ELK renderer in
both consumers unless the source explicitly chooses a layout. User source is
parsed before Typograph adds its render-only theme and layout directive so
diagnostic lines refer to user-authored text.

The command uses an installed Chromium-based browser rather than adding a
browser download or native image dependency to the published CLI. Browser
discovery supports Chrome, Chromium, Edge, and Brave, plus the explicit
`TYPOGRAPH_CHROMIUM_PATH` environment variable or `--browser` path. The runtime:

- loads only assets covered by the packaged runtime manifest and verifies each
  asset's size and SHA-256 digest before starting the browser;
- binds an ephemeral `127.0.0.1` server with an unguessable session token and
  validates `Host`, `Origin`, fetch site, method, media type, and body limits;
- uses a fresh temporary browser profile, restrictive CSP and permissions
  policy, and host-resolution rules that deny non-loopback names;
- retains Chromium's native process sandbox and never uses `--no-sandbox`; and
- validates the returned PNG signature, dimensions, declared layout engine, and
  size before allowing the output repository to create the file.

Loopback binding and a token reduce local exposure but are not substitutes for
process isolation. The Chromium sandbox is the execution-containment boundary;
artifact provenance and attestation establish what was distributed, while CSP,
network restrictions, verified assets, and protocol validation constrain what
that code can do at runtime.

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
resource remains. The current implementation conservatively treats any URL-like
document string as an external reference and can therefore reject harmless prose.
This is an offline dependency-closure check, not provenance verification,
content trust, or sandboxing. Private and loopback network targets are denied by
default.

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
- Treat type packs and profiles as untrusted input, enforce size and nesting
  limits, and verify integrity before resolution.

Initial defensive limits are 1 MiB per artifact, 64 JSON nesting levels, 100,000
JSON values, 512 installed artifacts, 4,096 scanned directory entries, and four
installation-directory levels. Reads are bounded, invalid UTF-8 and prototype-
shaped keys are rejected, project symlinks must remain within the project root,
and installed user artifact directories reject symlinks. Raising these limits or
adding concurrent/network loading requires a security and memory-impact review.

Publishing is blocked unless the package identity, npm organization ownership,
required branch protections, and recovery access are documented for maintainers.

## Implementation boundaries

Code may initially remain in one repository and publish as one package, but it
must maintain three internal dependency directions:

```text
document contract, type packs, profiles, resolver, and migrations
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

Bounded JSON decode and safety checks live in `src/core/json` and
`src/core/document/parseDocumentJson` (plus type-pack parsers under
`src/core/typeSystem`). The website and CLI both call these shared helpers; CLI
modules remain thin filesystem adapters and must not reintroduce a second parse
pipeline with weaker limits.

Type-system lifecycle commands use an application port with separate create-lock,
refresh-lock, install-pack, and install-profile use cases. Expected conflicts are
discriminated result data that command adapters must handle. The filesystem
repository maps the lock aggregate to canonical JSON, preserves validated bytes
during installation, and owns create-only and atomic-replacement mechanics.
Unexpected I/O failures and impossible aggregate invariants remain loud.

Implementation proceeds in this order:

1. Establish the canonical schema, type-pack and profile schemas, deterministic
   resolver, serializer, fixtures, and migration registry.
2. Build an isolated viewer and hardened standalone data envelope.
3. Package the editor assets and implement the loopback CLI server.
4. Implement commands and end-to-end tests from the packed npm tarball.
5. Add trusted release automation and update public documentation.

## Release gates

The landing-page CLI and eject promises are considered shipped only when:

- An exact installed CLI version can create, open, edit, save, validate, format,
  migrate, bundle, and eject a fixture document without internet access.
- A newer runtime opens every retained legacy fixture without data loss.
- Unsupported or malformed input fails without changing the source file.
- User and project type packs resolve deterministically from a frozen lockfile;
  missing or tampered packs never cause silent substitution.
- A bundled document renders identically without its original project files.
- Opening a type pack or profile cannot execute code or activate a plugin.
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

Shareable type packs add dependency resolution and lockfile concepts to a tool
whose documents were previously self-contained. The explicit `bundle` operation
keeps that complexity out of one-file sharing while allowing teams to avoid
duplicating catalogs across many diagrams.

## Immediate follow-up backlog

These follow-ups are intentionally tracked without expanding the current CLI
implementation pass:

- Complete the external trusted-publisher and protected-environment setup in
  `docs/RELEASING.md`, plus CodeQL, secret scanning and push protection, and
  public-repository branch rules as part of release readiness. The repository
  now contains the OIDC staging workflow, checksums, SPDX SBOM generation, and
  GitHub attestation steps.
- Refine third-party notices from the reviewed production dependency closure to
  an exact build-module inventory while retaining fail-closed license review.
- Continue standardizing expected-failure handling across application and CLI use
  cases on strongly typed, discriminated `Result` contracts, following the
  [functional error handling pattern](https://khalilstemmler.com/articles/enterprise-typescript-nodejs/functional-error-handling/).
  Validate untrusted DTOs at adapter boundaries, use explicit repository
  mappers, remove nullable and primitive-or-value-object repository contracts,
  and reserve exceptions for impossible invariants. Keep repository and external
  I/O async, run independent reads concurrently, and move CPU-heavy browser work
  behind worker ports when profiling justifies the added boundary.
- Add deterministic document-to-PDF rendering suitable for node-oriented reports
  and source-controlled automation.
- Add syntax-highlighted code-to-PNG rendering for document systems that require
  source examples to be embedded as images.
- Define a host-owned CLI render port for installed visualization plugins. A
  contribution may declare bounded static targets such as PNG and, later,
  self-contained visualization-only HTML for embedded contexts. Keep output
  paths, capability checks, resource limits, diagnostics, and offline packaging
  under host control; documents must not select or install executable renderer
  code.

### AI-native interoperability and provenance

Before exposing documents to agent-controlled workflows, write a dedicated ADR
and threat model covering these follow-ups:

- Add a project-scoped
  [MCP adapter](https://modelcontextprotocol.io/specification/2025-11-25/server/index)
  over application use-case ports rather than repositories or aggregates. Start
  with local `stdio`, read-only resources and tools, no network access, and an
  explicit opt-in write mode. Use separate create, rename, connect, move, and
  delete tools rather than a generic patch, upsert, shell, or arbitrary-path tool.
  Require an expected document revision or digest for mutations and support
  plan/diff before apply. Represent long-running render and export work as
  cancellable MCP tasks rather than blocking tool calls.
- Give every tool exact input and output schemas, validate untrusted DTOs once at
  the adapter boundary, map them into trusted domain commands, and return typed
  tool-execution errors. Treat labels, descriptions, type packs, imported
  resources, and tool results as untrusted data rather than instructions. Do not
  recursively decode embedded content; enforce byte, depth, expansion, time,
  memory, and invocation limits after any declared decoding step.
- Define capability tiers for inspect-only, local mutation, publication/network,
  and executable-plugin workflows. Keep the first tier read-only by default;
  require explicit server startup capabilities and client confirmation for
  mutations, destructive operations, external transmission, or plugin execution.
  Record tool calls and resulting domain events in an auditable log. A future
  remote HTTP transport requires a separate review against the
  [MCP authorization and security guidance](https://modelcontextprotocol.io/docs/tutorials/security/security_best_practices)
  for OAuth, audience-bound tokens, least-privilege scopes, HTTPS, session
  isolation, and token-passthrough prevention.
- Generate the conventional software SBOM and signed MCP
  [`server.json` metadata](https://modelcontextprotocol.io/registry/about) for an
  MCP-only distribution. Add a
  [CycloneDX AI/ML-BOM](https://www.cyclonedx.org/capabilities/mlbom/) or
  [SPDX 3.0.1 AI Profile](https://spdx.github.io/spdx-spec/v3.0.1/model/AI/AI/)
  only when a deployment actually contains or configures models, datasets,
  prompts, policies, or model services. Inventory exact provider/model
  identifiers, datasets, prompt and policy versions, tool-schema versions,
  plugins, network destinations, hashes, licenses, evaluations, and provenance.
  State explicitly that a BOM provides inventory and traceability, not
  prompt-injection defense. Treat registry discovery as metadata rather than
  trust, and independently verify package hashes, signatures, and provenance.
- Prototype detached document signatures over a strict
  [RFC 8785 canonical](https://www.rfc-editor.org/info/rfc8785/) document digest
  plus the type-pack/profile lock digest. Prefer a versioned sidecar
  [Sigstore bundle](https://docs.sigstore.dev/cosign/signing/signing_with_blobs/),
  with signer identity, issuer or key, timestamp, transparency proof, and the
  exact covered media type visible to the verifier. Model `sign`, `verify`, and
  trust-policy management as separate CLI use cases, and return verification
  states such as verified, unsigned, untrusted signer, invalid, and dependency
  mismatch as data. Trust policy must pin accepted identities or keys; any valid
  signature is not automatically trusted. Use a
  [DSSE](https://github.com/secure-systems-lab/dsse) or in-toto attestation when
  semantic provenance claims are needed rather than inventing a signature
  envelope.
- Sign type packs, profiles, executable plugins, runtime releases, and final HTML
  artifacts independently so a document signature cannot imply trust in mutable
  dependencies. Evaluate
  [C2PA Content Credentials](https://spec.c2pa.org/specifications/specifications/2.4/index.html)
  separately for rendered PDF or PNG provenance. Maintain adversarial fixtures
  for encoded instructions, Unicode controls, oversized expansion, stale
  revisions, confused-deputy flows, and cross-document data exfiltration at each
  capability tier.

## Alternatives rejected

- Website-only viewing: it does not provide version pinning or durable offline use.
- Downloading a selected runtime when the CLI starts: it adds cache, availability,
  and supply-chain failure modes to ordinary local use.
- Embedding the full editor in every HTML export: it increases size and couples a
  supposedly immutable artifact to persistence and editing behavior.
- Keeping undo events in canonical source files: it makes reviews noisy and turns
  transient editing history into a compatibility burden.
- Treating user-level type definitions as implicit dependencies: it makes a
  document render differently on another machine without leaving evidence in
  source control.
- Allowing executable code in type packs or profiles: it turns opening ordinary
  diagram data into a software-installation event.
- Silently repairing invalid documents: it can disguise corruption as successful
  migration and cause data loss.
