# Product Roadmap

Typograph treats diagrams as portable, source-controlled data. The browser app,
versioned CLI, exporters, and future integrations should preserve that model:
documents remain useful without an account, a hosted project, or a particular
Typograph deployment.

## Release Readiness

- Complete maintainer UAT against the exact packed `@typograph/cli` tarball.
- Publish from GitHub Actions through npm trusted publishing (OIDC), without a
  long-lived npm write token.
- Generate npm provenance and a GitHub attestation for the release tarball, then
  document how consumers can verify both.
- Produce and attest an SPDX SBOM for each CLI release.
- Move GitHub Pages deployment to GitHub's first-party OIDC-backed Pages actions
  with a protected `github-pages` environment.
- Gate dependency and license changes with Socket, lockfile review, stale-package
  checks, generated third-party notices, and explicit license-policy approval.
- Extract and verify the portable viewer runtime before the first stable release.

## Source-Aware Documents

- Add a built-in repository graph importer that can represent a local directory
  or GitHub repository as folder and document nodes.
- Render Markdown files inside document nodes, with explicit include/exclude
  patterns, maximum recursion, file-count limits, and file-size limits.
- Pin remote imports to a Git commit and record their source and integrity so a
  graph can be reproduced and reviewed.
- Keep repository import data-only: do not execute repository code, package
  scripts, Markdown HTML, or plugin hooks while scanning.
- Support deliberate refreshes that produce ordinary, reviewable document diffs.

## Type Systems And Plugins

- Finish project lock, install, and refresh workflows for shareable type packs
  and task profiles.
- Promote the existing local graph-reference flow into distinct
  `LocalGraphReference` and `SignedRemoteGraphReference` value objects instead of
  extending one optional-field shape with transport and signature concerns.
- Add an asynchronous graph-reference resolver port with typed, recoverable trust
  failures. Capability-scoped adapters may fetch data-only graphs from object
  storage such as S3, but must verify a signed manifest, content digest,
  cryptographic identity, schema, and explicit trust policy before presenting a
  reference as trusted.
- Keep fetched graphs data-only and grant network access separately; opening a
  document must never execute remote graph data.
- Extract a versioned, capability-scoped plugin protocol from the application
  core before supporting third-party executable plugins.
- Provide trusted built-in plugins for common workflows without granting them
  ambient filesystem or network access.
- Preserve explicit use cases and typed, recoverable failures at plugin and
  service boundaries.

## Export And Automation

- Render Typograph documents to PDF.
- Render Mermaid blocks to PNG with deterministic dimensions and fonts.
- Add CI examples for validation, formatting checks, frozen type resolution,
  and portable export.
- Add an MCP server for controlled diagram inspection and editing after its
  capability model, audit trail, and untrusted-content boundaries are defined.
- Investigate signed documents and verifiable import manifests so consumers can
  distinguish trusted authors and sources from merely valid data.

## Future Hosted Services

A future optional cloud service may add collaboration, managed storage, or
shared catalogs. Local files and the versioned CLI remain the durable format;
hosted features must not make existing documents dependent on that service.
