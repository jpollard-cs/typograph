# Security Scanning

Typograph separates dependency advisories from supply-chain analysis so each
command has one predictable purpose.

## Local Commands

- `pnpm run security` checks the complete dependency graph for high and critical
  package advisories.
- `pnpm run security:advisories:prod` checks only dependencies shipped in the
  application bundle.
- `pnpm run security:socket` submits the lockfile and manifests to Socket for
  supply-chain analysis. It requires a configured Socket CLI session or a
  `SOCKET_SECURITY_API_KEY` with a default organization.

The Socket command uses `socket ci`, which reads `pnpm-lock.yaml` directly. Do
not generate a `package-lock.json` or route the scan through Socket's npm
wrapper.

## CI Behavior

The security job always installs from the frozen pnpm lockfile and runs the
advisory scan. It runs Socket independently, even when the advisory scan finds a
problem, when `SOCKET_SECURITY_API_KEY` is available. This keeps forked pull
requests useful without exposing repository secrets and ensures one scanner
cannot prevent the other from reporting.

`socket.yml` remains the policy source for Socket issue severities and license
rules.

## Pre-Commit Behavior

The pre-commit hook runs `security:socket` only when
`SOCKET_SECURITY_API_KEY` is configured. It does not run the registry advisory
check because commits must remain possible without network access. CI always
runs that advisory gate.
