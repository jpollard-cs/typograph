# ADR 0002: Licensing, extension, and portability boundaries

- Status: Accepted architecture; public release blocked on legal review
- Date: 2026-07-17
- Decision owners: Typograph maintainers

## Context

Typograph is intended to be open source and commercially usable while ensuring
that distributed or hosted improvements to the core remain available to users.
At the same time, the project wants a healthy ecosystem of independently sold
plugins and source-controlled documents that do not acquire application-license
obligations.

A license label cannot create those boundaries by itself. The code must expose
separate, versioned ports for interoperability instead of asking plugin authors
to import application internals. The self-contained HTML exporter also embeds
runtime code, so it must not be treated as data-only output.

## Decision

### Reciprocal core

The editor, browser application, internal plugin registry, and CLI are licensed
under `AGPL-3.0-or-later`.

The project may offer a separate commercial license for the same core to parties
that need proprietary modification, embedding, or distribution rights. This is
possible only for code whose commercial licensing rights the project controls.

### User-owned data and permissive schemas

Canonical documents, type packs, profiles, and lockfiles are data contracts.
Typograph does not claim ownership of user-authored data.

Published JSON Schemas and future protocol schemas are licensed under
Apache-2.0. This permits independent validators, source-control tooling, and
commercial integrations without granting permissive rights to the editor.

### Explicit plugin port

The current TypeScript plugin registry is internal and remains part of the
AGPL-covered application. It must not be documented as a stable proprietary
plugin boundary.

Before stable third-party plugins are supported, the project will introduce a
separate `@typograph/plugin-sdk` package with:

- a versioned, boundary-validated protocol;
- data-transfer objects that do not expose domain entities or mutable stores;
- explicit capabilities instead of ambient application access;
- asynchronous request and result contracts;
- an Apache-2.0 license; and
- compatibility tests against supported core versions.

Independent plugins that use only this port may use any license. Code that
modifies, links through internal APIs, or incorporates the core does not become
an independent plugin merely because it is labeled one.

An explicit plugin exception will be considered only if counsel concludes the
separate package and protocol do not provide enough certainty. Any exception
must be narrow enough that it cannot be used to replace core modules
proprietarily.

### Portable runtime

The portable viewer will become a separately owned package with the minimum code
needed to render and download a document. It will not contain editor, mutation,
plugin-hosting, or cloud capabilities.

That package will be licensed permissively after dependency and ownership
review. Until this extraction is complete, an ejected HTML file contains
AGPL-covered runtime code and must not be described as license-neutral.

### Brand identity

The code license does not grant rights to present modified distributions as
official Typograph releases. A separate trademark policy permits truthful
compatibility references while requiring forks to use distinct branding.

### Contribution rights

The project will not merge external code contributions into dual-licensed core
without a contributor agreement that grants the rights needed for both AGPL and
commercial licensing. Sign-off under a Developer Certificate of Origin may be
used for provenance but is not a substitute for those rights.

## Release gates

The first public stable CLI release requires:

1. review of the licensing plan, contributor agreement, and trademark policy by
   qualified counsel;
2. extraction and license verification of the portable viewer runtime;
3. unambiguous package-level license metadata and included license texts;
4. a generated third-party notice inventory for every distributed runtime;
5. packed-artifact tests that verify those files and metadata; and
6. maintainer UAT of the exact release candidate artifact.

The public plugin SDK is a separate milestone. Existing internal extension code
does not satisfy it.

## Consequences

- Companies can use Typograph commercially under the AGPL without paying.
- Covered modifications must remain available under the AGPL when its
  distribution or network-use conditions apply.
- Companies that require proprietary rights can negotiate a commercial license.
- Independent plugin vendors have a deliberately permissive integration
  surface once the SDK exists.
- Documents and validators remain portable across implementations.
- The portable viewer cannot accidentally become a permissive back door into
  editor functionality.
- Maintaining commercial licensing rights adds contributor-governance work and
  requires legal review before accepting external code.
