# Product Roadmap

Typograph treats diagrams as portable, source-controlled data. The browser app,
versioned CLI, exporters, and future integrations should preserve that model:
documents remain useful without an account, a hosted project, or a particular
Typograph deployment.

## Release Readiness

- The release workflow now creates a deterministic CLI candidate, SPDX 2.3 SBOM,
  checksums, GitHub attestations, and an npm OIDC staging request without a
  long-lived publish token. Complete the external bootstrap and protected-
  environment setup in `docs/RELEASING.md` before using a stable tag.
- Complete maintainer UAT against the exact packed `@typograph/cli` tarball.
- Make the release repository public so npm provenance and GitHub artifact
  attestations are available, then bootstrap `@typograph/cli` once and configure
  its stage-only trusted publisher.
- Before changing visibility, scan every Git ref for secrets, rotate any exposed
  credentials, and choose an audited clean public root or complete GitHub's full
  sensitive-data removal process.
- GitHub Pages now deploys through GitHub's first-party OIDC-backed Pages
  actions and a protected `github-pages` environment.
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
