# Typograph 0.1 release UAT

Status: **Not approved**

This checklist records human acceptance of one exact release candidate. Passing
CI is a prerequisite, not a substitute for maintainer UAT. Do not publish the
npm package, create a stable Git tag, or describe version 0.1 as generally
available until the sign-off section is complete.

Use this file as a template: copy it into a release-tracking issue or another
immutable release record. Do not fill it in and commit it after building the
candidate, because that commit would have a different candidate identity. The
first publication follows [FIRST_CLI_RELEASE_RUNBOOK.md](FIRST_CLI_RELEASE_RUNBOOK.md).

## Candidate identity

- Candidate version:
- Git commit:
- Pull request stack:
- Packed filename:
- Packed SHA-256:
- Package size:
- Test date:
- Tester:
- Operating systems:
- Browsers and versions:

If the commit, lockfile, generated runtime, package metadata, or tarball changes,
the candidate identity changes and affected scenarios must be repeated.

## Automated prerequisites

- [ ] Required GitHub checks pass for the candidate commit.
- [ ] Socket supply-chain analysis passes.
- [ ] Dependency review reports no unapproved license or provenance changes.
- [ ] Workflow actions are pinned to immutable commits.
- [ ] Unit, integration, smoke, and packed-package tests pass.
- [ ] Packed viewer tests pass in Chromium, Firefox, and WebKit.
- [ ] Third-party notices match the bundled runtime.
- [ ] The release dry run produces an SPDX 2.3 SBOM, `SHA256SUMS`, and a release
      manifest.
- [ ] `pnpm run release:cli:verify` accepts the downloaded candidate without
      modification.
- [ ] Core, schema, and future portable-runtime packages match the published license boundaries.
- [ ] No install scripts or runtime package dependencies appear in the packed CLI.

## Clean installation

- [ ] Install the exact tarball into a new empty project with lifecycle scripts disabled.
- [ ] Confirm `typograph --version` matches the packed package version.
- [ ] Confirm `typograph --help` lists only the intended commands.
- [ ] Repeat the install with an empty npm cache or offline cache prepared from the candidate.
- [ ] Confirm ordinary commands make no package-manager or runtime download requests.

## Canonical document workflow

- [ ] Create a document with `typograph new` and validate it.
- [ ] Verify `format --check` accepts canonical output.
- [ ] Make a noncanonical formatting change and verify `format --write` repairs only formatting.
- [ ] Open the document, add and edit nodes and edges, save, close, and validate again.
- [ ] Confirm editor saves are atomic and preserve a valid document after interruption.
- [ ] Modify the source file externally during an editor session and confirm the conflict is loud.
- [ ] View the document in read-only mode and confirm no editing or write endpoint is available.
- [ ] Migrate every committed compatibility fixture and inspect the resulting diff.
- [ ] Confirm a document requiring a newer runtime is rejected with an actionable message.

## Semantic diff and merge

Use the committed [three-way merge UAT lab](../examples/merge-uat/README.md) for
the representative automatic and needs-review runs below.

- [ ] Confirm identity-collection reordering alone produces an identical semantic diff.
- [ ] Confirm `diff --check` exits `0` for identical documents, `1` for differences, and `2` for invalid input.
- [ ] Merge independent node, edge, layout, type-definition, and extension changes from a common base.
- [ ] Confirm independent line edits to the same Markdown field merge automatically.
- [ ] Confirm overlapping Markdown edits produce typed, one-based conflict hunks without writing conflict markers into the document.
- [ ] Validate the automatically merged document and inspect its deterministic formatting.
- [ ] Create scalar, delete-versus-edit, topology, layout, ordered-list, and dependency-lock conflicts.
- [ ] Confirm every conflicted merge exits `1` and never creates the requested document output.
- [ ] Write a conflict report and verify its input paths and SHA-256 digests match the exact source bytes.
- [ ] Confirm malformed, aggregate-invalid, over-depth, over-value, and over-entity inputs exit `2` with actionable paths.
- [ ] Confirm an existing document or report output is never replaced and retains its original bytes.
- [ ] Run merge and diff with installed plugins enabled and confirm no lifecycle hook executes.

## Type packs and profiles

- [ ] Validate representative type-pack and task-profile artifacts.
- [ ] Resolve project and user artifacts and verify the documented precedence order.
- [ ] Create a lockfile through the explicit lock-creation use case.
- [ ] Refresh an existing lockfile through the distinct refresh use case.
- [ ] Resolve with frozen mode and no network access.
- [ ] Confirm missing, ambiguous, out-of-range, and digest-mismatched artifacts are rejected.
- [ ] Install a pack and a profile through their separate installation use cases.
- [ ] Confirm installation never executes artifact code or lifecycle scripts.
- [ ] Bundle a document and verify definitions are embedded while provenance remains recorded.

## Portable HTML

- [ ] Eject a representative document with `--frozen-lockfile --strict-portable`.
- [ ] Open the result directly from `file://` in Chromium, Firefox, and WebKit.
- [ ] Repeat at desktop and narrow mobile viewport sizes.
- [ ] Confirm the diagram is visible, framed correctly, and navigable.
- [ ] Confirm downloading canonical JSON reproduces the bundled document.
- [ ] Confirm no HTTP, WebSocket, media, font, or worker request leaves the file.
- [ ] Confirm CSP reports no violation during normal use.
- [ ] Confirm hostile HTML/script-closing text renders as data and never executes.
- [ ] Confirm URL-like content is rejected in strict-portable mode.
- [ ] Confirm Tron documents render without audio controls or bundled audio media.
- [ ] Confirm all required portable-runtime license and source notices are present.

## Mermaid PNG rendering

- [ ] Render a representative flowchart with `typograph render mermaid` and confirm the CLI reports `ELK` layout.
- [ ] Inspect the PNG at 1x and 2x scale for complete labels, arrows, shapes, padding, and nonblank pixels.
- [ ] Repeat with dark, neutral, transparent, and explicit hex backgrounds.
- [ ] Confirm an existing output is rejected before Chromium starts and its bytes remain unchanged.
- [ ] Confirm malformed Mermaid returns a nonzero exit code, source excerpt, and structured `--json` diagnostic.
- [ ] Confirm missing, empty, oversized, and invalid UTF-8 sources fail without creating output.
- [ ] Confirm automatic browser discovery and explicit `--browser` selection on each supported operating system.
- [ ] Inspect the render session and confirm it uses only verified loopback runtime assets with no external requests.
- [ ] Confirm temporary browser profiles are removed after success, failure, and timeout.
- [ ] Tamper with a packaged render asset and confirm integrity verification fails before Chromium launches.

## Performance and resilience

- [ ] Run the supported stress test with at least 1,000 representative nodes.
- [ ] Record load time, longest main-thread task, heartbeat gap, and DOM node count.
- [ ] Exercise pan, zoom, selection, layout, editing, save, and reload under stress.
- [ ] Confirm repeated layout or reconciliation does not cause unbounded growth.
- [ ] Leave an editor session open for at least 30 minutes and confirm it remains responsive.
- [ ] Test an empty document, one-node document, disconnected graph, deep groups, and dense edges.

## Security boundaries

- [ ] Confirm local servers bind only to `127.0.0.1` by default.
- [ ] Confirm missing and incorrect session tokens are rejected.
- [ ] Attempt encoded traversal, symlink escape, oversized input, and non-regular files.
- [ ] Confirm the viewer has no save route and cannot be changed into editor mode by a query string.
- [ ] Inspect browser requests and confirm no document data is uploaded.
- [ ] Confirm lockfile and template integrity checks fail closed after tampering.
- [ ] Confirm the packed artifact contains only the allowlisted files.
- [ ] Review npm provenance, repository URL, issue URL, license metadata, and notices.
- [ ] Confirm the tagged workflow requests OIDC only in the no-checkout attestation and staging job.

## Documentation and product claims

- [ ] Follow the public quickstart from a clean directory without undocumented knowledge.
- [ ] Verify every documented command and option against `--help`.
- [ ] Verify landing-page portability and local-first claims against observed behavior.
- [ ] Open a fresh default document and confirm the compact product tour includes rich Markdown, Mermaid, and representative line and bar charts.
- [ ] Verify the plugin page's real screenshot loads and its trust, provider, and strict-portability claims match released behavior.
- [ ] Verify docs clearly distinguish released behavior from planned plugin/cloud features.
- [ ] Verify diagrams remain usable without an account, hosted service, or network connection.
- [ ] Review desktop and mobile docs pages for overflow, overlap, broken links, and readability.

## Sign-off

Complete this only after every required item passes or has an explicitly approved,
linked exception.

- Decision: [ ] Approved [ ] Rejected
- Approved candidate commit:
- Approved packed SHA-256:
- Exceptions and issue links:
- Maintainer name:
- Date:

After sign-off, follow [RELEASING.md](RELEASING.md). Approve the protected GitHub
environment only if the tagged workflow reproduces the SHA-256 recorded above,
then independently review and approve npm's staged package with 2FA.
