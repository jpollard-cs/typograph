# Security Policy

## Supported Versions

Security fixes are applied to the `main` branch and the latest published
Typograph CLI release. Older website deployments, CLI releases, and ejected HTML
files are immutable and should be regenerated with a fixed release when an issue
affects their bundled runtime.

## Reporting a Vulnerability

Please do not disclose a suspected vulnerability in an issue, discussion, or
pull request. While the repository is private, collaborators should create a
draft repository security advisory from the Security tab or contact a repository
administrator privately.

When the repository becomes public, use GitHub's private vulnerability reporting
flow:

https://github.com/jpollard-cs/typograph/security/advisories/new

Include the affected version or commit, reproduction steps, expected impact, and
any known workarounds. Avoid including secrets or unrelated personal data. We
will acknowledge the report privately, investigate it, and coordinate disclosure
after a fix is available.

## Supply-Chain Reports

Reports about malicious packages, compromised maintainer accounts, dependency
confusion, unsafe lifecycle scripts, or release provenance are in scope. Include
the exact package name, version, integrity digest, and evidence when possible.

## Preventive Controls

Dependency installation is governed by the committed lockfile and pnpm policy.
The package manager is digest-pinned; newly published versions wait seven days;
registry trust cannot silently downgrade; exotic transitive sources are
blocked; and dependency lifecycle scripts require explicit review. CI runs npm
advisory checks and Socket supply-chain analysis. Tagged releases fail closed if
Socket is unavailable.

GitHub Actions are pinned to immutable commit SHAs, checkout credentials are not
persisted, and workflow permissions are scoped per job. CLI packaging derives
third-party notices from the bundled dependency inventory and fails when it
encounters an unreviewed license expression.

Release candidates are built and browser-tested without publishing credentials.
The workflow records SHA-256 checksums and an SPDX 2.3 SBOM, then transfers the
exact candidate to a separate no-checkout job with short-lived GitHub OIDC
permission. That job verifies the candidate, creates GitHub artifact and SBOM
attestations, and stages it through npm trusted publishing. A maintainer must
separately approve the staged package with npm 2FA; no long-lived npm token is
stored in GitHub.

Implementation details and verification commands live in
[the release process](docs/RELEASING.md). These controls reduce risk but do not
make dependencies or releases intrinsically trustworthy; reports about gaps or
bypass paths remain welcome.

## Remote Document URLs

The website `?url=` / Open-from-URL path fetches only allowlisted raw HTTPS
hosts and never follows redirects off that allowlist. It does not fetch type
packs or other URLs referenced inside a document. Prefer an `integrity=`
`sha256-…` digest when sharing so recipients can detect tampering. Optional
`node` / `block` / `theme` / `cvd` / `embed` query params are selectors and UI
chrome only — they are not an executable payload and `embed=1` does not weaken
origin or CSP. Reports of SSRF, allowlist bypass, or unexpected network fetches
from this path are in scope.
