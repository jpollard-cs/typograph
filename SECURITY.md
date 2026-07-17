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
