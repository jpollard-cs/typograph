# First Typograph CLI release runbook

Use this runbook once, for the first public `@typograph/cli` release. It puts
repository disclosure, maintainer UAT, GitHub OIDC, npm trusted publishing, and
npm's staged approval into one ordered procedure. For later releases, use
[RELEASING.md](RELEASING.md). The scenario-level acceptance checklist lives in
[UAT.md](UAT.md).

The intended trust boundary is:

1. An unprivileged job builds and tests one exact tarball.
2. A protected GitHub environment admits that tarball to a separate job.
3. The second job has no checkout and no long-lived npm credential. GitHub OIDC
   lets it attest and stage only that tarball.
4. npm keeps the staged version private until a maintainer inspects it and
   approves it with 2FA.

OIDC limits credential lifetime and binds publish authority to an expected
repository, workflow, and environment. Provenance records which workflow
produced an artifact. Neither mechanism proves that source code or a dependency
is safe; the build isolation, pinned inputs, security scans, UAT, staging, and
human approval remain necessary.

## Current preflight audit

This table records the live state observed on July 19, 2026. Recheck every item
instead of assuming the snapshot is still current.

| Control                                  | Observed state                                             | Required before `v0.1.0`                 |
| ---------------------------------------- | ---------------------------------------------------------- | ---------------------------------------- |
| GitHub repository                        | Private                                                    | Public                                   |
| `@typograph/cli` on npm                  | Not found                                                  | Minimal `0.0.0` bootstrap exists         |
| GitHub `npm-release` environment         | Not configured                                             | Configured and protected                 |
| Branch and tag rulesets                  | Unavailable on the current private-repository plan         | Active after the repository is public    |
| `SOCKET_SECURITY_API_KEY` Actions secret | Configured                                                 | Configured                               |
| Release workflow                         | OIDC is limited to the no-checkout attestation/staging job | Unchanged or re-audited                  |
| npm trusted publisher                    | Cannot exist before the package exists                     | Exact stage-only relationship configured |

Do not create a stable tag until every required state is true.

## 1. Freeze and audit the public source

- [ ] Merge the complete release stack to `main` and stop accepting release
      changes while UAT is in progress.
- [ ] Confirm `packages/cli/package.json` contains the intended version and the
      exact repository URL `git+https://github.com/jpollard-cs/typograph.git`.
- [ ] Review all tracked files, branches, tags, pull-request refs, workflow logs,
      and generated artifacts for credentials or private material.
- [ ] Rotate any credential that ever entered Git. Rewriting a branch does not
      revoke a credential or remove GitHub's cached and pull-request refs.
- [ ] Decide whether to preserve the existing history. If a genuinely clean
      public root is required, publish an audited fresh repository rather than
      treating a force-push as complete erasure.
- [ ] Confirm the AGPL, schema license, trademark policy, contributor terms, and
      third-party notices are ready for public distribution.
- [ ] Make `jpollard-cs/typograph` public only after the audit passes.

Stop if a secret, private artifact, unknown license, or unexplained generated
file is found. Rotate or resolve it before continuing.

## 2. Protect GitHub release authority

In **Settings > Environments**, create `npm-release` with:

- [ ] The maintainer as a required reviewer.
- [ ] Self-review allowed while this remains a single-maintainer project.
- [ ] Deployment branches and tags restricted to protected `v*` release tags.
- [ ] Administrator bypass disabled where the repository plan exposes that
      control.
- [ ] No npm token, package credential, or unrelated secret stored in the
      environment.

In **Settings > Rules > Rulesets**:

- [ ] Protect `main`, require pull requests and the required CI checks, block
      force pushes, and prevent deletion.
- [ ] Protect tags matching `v*`: restrict creation to the maintainer and prevent
      updates or deletion after creation.
- [ ] Require reviewed pull requests for changes to
      `.github/workflows/release-cli.yml`.

Also confirm:

```bash
gh api repos/jpollard-cs/typograph --jq '{visibility, default_branch}'
gh api repos/jpollard-cs/typograph/environments/npm-release
gh api repos/jpollard-cs/typograph/rulesets
gh api repos/jpollard-cs/typograph/actions/secrets --jq '.secrets[].name'
```

The output must show a public repository, `main`, the protected environment and
rulesets, and `SOCKET_SECURITY_API_KEY`. The secret API reports names, not secret
values.

## 3. Bootstrap the npm package name

npm cannot stage a brand-new package or attach a trusted publisher to a package
that does not exist. Claim the name once with a deliberately inert `0.0.0`
package. Do **not** publish the real CLI package manually for this step.

- [ ] Confirm control of the npm `@typograph` organization.
- [ ] Require 2FA for its maintainers and store npm recovery codes separately
      from everyday credentials.
- [ ] Sign in interactively and confirm the expected account:

```bash
npm login --auth-type=web --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
```

From the public repository root, create an isolated bootstrap directory:

```bash
REPO_ROOT="$PWD"
BOOTSTRAP_DIR="$(mktemp -d)"
cd "$BOOTSTRAP_DIR"
npm init --yes
npm pkg set \
  name='@typograph/cli' \
  version='0.0.0' \
  description='Reserved package for verified Typograph CLI releases.' \
  license='AGPL-3.0-or-later' \
  repository.type='git' \
  repository.url='git+https://github.com/jpollard-cs/typograph.git' \
  'files[0]=README.md' \
  'files[1]=LICENSE'
npm pkg delete scripts dependencies devDependencies optionalDependencies peerDependencies bin
printf '%s\n' '# Typograph CLI' '' 'This inert package reserves the name for verified Typograph CLI releases.' > README.md
cp "$REPO_ROOT/LICENSE" LICENSE
npm pack --dry-run --ignore-scripts
npm publish --access=public --ignore-scripts --registry=https://registry.npmjs.org/
```

Inspect the dry-run inventory before approving the interactive publish. It must
contain only `package.json`, `README.md`, and `LICENSE`, with no executable,
lifecycle script, dependency, or runtime. Then verify the registry
independently:

```bash
npm view @typograph/cli@0.0.0 name version license repository \
  --json \
  --registry=https://registry.npmjs.org/
```

The bootstrap version is intentionally not the release candidate and will not
have CI provenance. Never reuse `0.0.0`.

## 4. Configure npm's stage-only trusted publisher

In the npm package's **Settings > Trusted publishing** page, create exactly one
GitHub Actions relationship:

| Setting              | Value                    |
| -------------------- | ------------------------ |
| Organization or user | `jpollard-cs`            |
| Repository           | `typograph`              |
| Workflow filename    | `release-cli.yml`        |
| Environment name     | `npm-release`            |
| Allowed action       | `npm stage publish` only |

Leave `npm publish` unchecked. npm does not validate these values when they are
saved, so spelling and case matter. As a CLI alternative with npm 11.15 or
newer:

```bash
npm trust github @typograph/cli \
  --repo jpollard-cs/typograph \
  --file release-cli.yml \
  --env npm-release \
  --allow-stage-publish \
  --registry=https://registry.npmjs.org/
npm trust list @typograph/cli --json --registry=https://registry.npmjs.org/
```

Then, in **Settings > Publishing access**:

- [ ] Select **Require two-factor authentication and disallow tokens**.
- [ ] Revoke any npm automation or granular token that can publish this package.
- [ ] Confirm no `NPM_TOKEN` or `NODE_AUTH_TOKEN` secret exists in GitHub.

The trusted relationship should allow `npm stage publish` and should not allow
`npm publish`. OIDC cannot be proven merely by saving this form; the first
successful staging job in step 8 is the integration test.

## 5. Build the candidate on `main`

Run the local release gates from a clean checkout:

```bash
corepack enable
pnpm install --frozen-lockfile --ignore-scripts
pnpm run security:ci
pnpm run validate
pnpm run build:skip-validation
pnpm run test:cli:pack:skip-build
pnpm run test:e2e:smoke
git status --short
```

- [ ] Every command passes.
- [ ] The final Git status is clean.
- [ ] Socket passes in GitHub for the same commit.
- [ ] All release workflow actions remain pinned to full commit SHAs.
- [ ] `NPM_CLI_VERSION` remains at least 11.15.0 and `NODE_VERSION` remains at
      least 22.14.0 in `.github/workflows/release-cli.yml`.

## 6. Produce and record the UAT candidate

Run the **Release CLI** workflow manually on `main`. Manual dispatch builds the
candidate but does not run the OIDC-enabled staging job.

```bash
gh workflow run release-cli.yml --ref main
gh run list --workflow release-cli.yml --event workflow_dispatch --limit 1
gh run watch <run-id> --exit-status
mkdir -p /tmp/typograph-uat-v0.1.0
gh run download <run-id> \
  --name typograph-cli-release-candidate \
  --dir /tmp/typograph-uat-v0.1.0
```

Copy [UAT.md](UAT.md) into a release-tracking issue or another immutable release
record, and fill in the commit, filename, byte size, and SHA-256 from the
workflow. Do not commit the completed checklist onto the candidate branch: that
would create a different commit and therefore a different candidate.

Verify the downloaded evidence:

```bash
cd /tmp/typograph-uat-v0.1.0
shasum -a 256 -c SHA256SUMS
CANDIDATE_DIR="$PWD"
CANDIDATE_COMMIT="$(jq -r '.source.commit' release-manifest.json)"
CANDIDATE_REF="$(jq -r '.source.ref' release-manifest.json)"
CANDIDATE_CREATED_AT="$(jq -r '.source.createdAt' release-manifest.json)"
cd /path/to/typograph
pnpm run release:cli:verify -- \
  --directory "$CANDIDATE_DIR" \
  --commit "$CANDIDATE_COMMIT" \
  --ref "$CANDIDATE_REF" \
  --created-at "$CANDIDATE_CREATED_AT"
```

## 7. Complete UAT against the tarball

- [ ] Complete every applicable scenario in the copied [UAT checklist](UAT.md).
- [ ] Install the tarball into a new directory with lifecycle scripts disabled.
- [ ] Exercise `new`, `validate`, `format`, `diff`, `merge`, `view`, `open`,
      `eject`, and `render mermaid` from the packed CLI.
- [ ] Test the ejected HTML from `file://` in Chromium, Firefox, and WebKit.
- [ ] Confirm the docs, plugin page, fresh default diagram, mobile editor, and
      strict-portable behavior match the release claims.
- [ ] Record all exceptions with issue links and explicitly approve or reject the
      candidate.

Any source, lockfile, generated runtime, package metadata, or tarball change
invalidates the candidate. Build a new candidate and repeat affected UAT.

## 8. Tag, attest, and stage with OIDC

Only after UAT approval, tag the exact approved commit. Prefer a signed tag:

```bash
git fetch origin main
git tag -s v0.1.0 <approved-commit>
git push origin v0.1.0
```

The tagged workflow rebuilds the candidate and pauses at `npm-release` before
the OIDC-enabled job starts.

- [ ] Confirm the tag points to the approved commit on `main`.
- [ ] Confirm all unprivileged build, security, browser, and packaging checks
      pass.
- [ ] Compare the workflow's tarball SHA-256 with the UAT-approved SHA-256.
- [ ] Approve the `npm-release` environment only when the hashes match.
- [ ] Confirm the second job performs no checkout, accepts no npm token, verifies
      transferred files, generates GitHub artifact and SBOM attestations, and
      invokes `npm stage publish`.
- [ ] Confirm the job stages `@typograph/cli@0.1.0`; it must not make the version
      public.

A successful stage proves that npm accepted a short-lived OIDC identity matching
`jpollard-cs/typograph`, `release-cli.yml`, `npm-release`, and the allowed
stage-publish action. An `ENEEDAUTH` failure usually means one of those npm trust
fields, the package repository URL, the GitHub-hosted runner, or
`id-token: write` does not match. Fix the configuration; never add an npm token
as a shortcut.

## 9. Inspect and approve the npm stage

Use Node 22.14 or newer and npm 11.15 or newer:

```bash
npm stage list @typograph/cli --registry=https://registry.npmjs.org/
npm stage view <stage-id> --registry=https://registry.npmjs.org/
npm stage download <stage-id> --registry=https://registry.npmjs.org/
shasum -a 256 typograph-cli-0.1.0.tgz
tar -tzf typograph-cli-0.1.0.tgz
gh attestation verify typograph-cli-0.1.0.tgz \
  --repo jpollard-cs/typograph
gh attestation verify typograph-cli-0.1.0.tgz \
  --repo jpollard-cs/typograph \
  --predicate-type https://spdx.dev/Document/v2.3
```

- [ ] The downloaded stage hash equals the UAT and tagged-workflow hash.
- [ ] The tarball inventory contains only the package allowlist.
- [ ] Both GitHub attestations verify against this repository and workflow.
- [ ] The npm stage metadata has the intended version and `latest` tag.

If every check passes, publish with proof of presence:

```bash
npm stage approve <stage-id> --registry=https://registry.npmjs.org/
```

npm prompts for 2FA. If anything differs, run
`npm stage reject <stage-id> --registry=https://registry.npmjs.org/`, fix the
source, increment the version, and create a new candidate. Do not move or reuse
a release tag or package version.

## 10. Verify the public release

Use a new temporary directory and download from the public registry:

```bash
npm view @typograph/cli@0.1.0 dist.integrity dist.tarball repository \
  --json \
  --registry=https://registry.npmjs.org/
npm pack @typograph/cli@0.1.0 --registry=https://registry.npmjs.org/
gh attestation verify typograph-cli-0.1.0.tgz \
  --repo jpollard-cs/typograph
mkdir verify-install && cd verify-install
npm init --yes
npm install --ignore-scripts --save-exact @typograph/cli@0.1.0 \
  --registry=https://registry.npmjs.org/
./node_modules/.bin/typograph --version
npm audit signatures --registry=https://registry.npmjs.org/
```

- [ ] The registry tarball matches the approved SHA-256.
- [ ] npm provenance links to the public repository and tagged workflow.
- [ ] Registry signatures and provenance pass `npm audit signatures`.
- [ ] A clean install reports `0.1.0` and the CLI smoke workflow succeeds.
- [ ] Create the GitHub release from `v0.1.0` and attach the tarball, SPDX JSON,
      `SHA256SUMS`, release manifest, and completed UAT record.
- [ ] Re-audit the npm trusted publisher and confirm it remains stage-only.

Published npm versions are immutable. For a bad release, deprecate the affected
version, fix forward, and publish a new patch through this process. Do not
overwrite, retag, or silently replace released bytes.

## Authoritative references

- [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
- [npm staged publishing](https://docs.npmjs.com/staged-publishing/)
- [npm trust CLI](https://docs.npmjs.com/cli/v11/commands/npm-trust/)
- [GitHub OIDC reference](https://docs.github.com/en/actions/reference/security/oidc)
- [GitHub artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)
- [GitHub deployment environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
