# Security Scanning

Typograph keeps deterministic repository checks, dependency advisories, and
supply-chain analysis as explicit operations.

## Local Commands

- `pnpm run security:workflows` verifies that workflow actions use immutable
  commit pins.
- `pnpm run audit` checks the complete dependency graph for known advisories.
- `pnpm run audit:prod` checks dependencies shipped in the application.
- `pnpm run security` runs the workflow-pin and advisory checks.
- `pnpm run security:socket` runs Socket supply-chain analysis against the
  project manifests and `pnpm-lock.yaml`.

Socket requires a configured CLI session or `SOCKET_CLI_API_TOKEN`. Do not
generate a `package-lock.json` or route the scan through an npm wrapper.

The workspace normally quarantines newly published package versions for seven
days. Exact versions may be listed under `minimumReleaseAgeExclude` only when
an active advisory requires a newer security release; package-wide or ranged
exceptions are not permitted.

## CI Behavior

The security job installs from the frozen pnpm lockfile, reviews dependency
changes when GitHub supports it, and runs the advisory checks. Socket then runs
independently whenever `SOCKET_SECURITY_API_KEY` is available, even if the
advisory step fails. This ensures one scanner cannot prevent the other from
reporting.

`socket.yml` remains the policy source for Socket issue severities and license
rules.

## Pre-Commit Behavior

The pre-commit hook always checks immutable workflow pins. It runs Socket only
when `SOCKET_CLI_API_TOKEN` is configured, because local commits must remain
possible without Socket credentials. CI remains the authoritative advisory and
supply-chain gate.
