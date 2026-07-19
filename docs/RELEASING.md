# Releasing the Typograph CLI

For the first public package publication, follow the ordered
[first-release runbook](FIRST_CLI_RELEASE_RUNBOOK.md). This document is the
repeatable procedure after the npm package, GitHub environment, and trusted
publisher exist.

Typograph releases one exact, tested `@typograph/cli` tarball. The release
workflow builds that candidate without publishing credentials, records its
SHA-256, generates an SPDX 2.3 SBOM, and transfers the candidate to a separate
job. Only that second job receives GitHub OIDC permission. It does not check out
or execute repository code; it verifies the transferred files, creates GitHub
artifact attestations, and submits the exact tarball to npm's staging area.

A maintainer must still inspect and approve the staged package with npm 2FA.
There is no `NPM_TOKEN` in this design and no workflow path that publishes a
package directly.

## Current external gates

The workflow can produce a complete dry-run candidate while this repository is
private. Tagged publication deliberately fails until the release repository is
public because:

- npm automatic provenance requires a public source repository and public
  package.
- GitHub artifact attestations for private repositories require GitHub
  Enterprise Cloud; they are available for public repositories on GitHub Free,
  Pro, and Team.
- npm staged publishing requires the package to exist already. As of this
  writing, `@typograph/cli` has not been published.

Do not weaken or bypass those checks. Complete the setup below before creating a
stable release tag.

## One-time npm setup

1. Create or confirm control of the npm `@typograph` organization and require
   2FA for its members.
2. Enable 2FA on every maintainer account and securely store the npm and GitHub
   recovery codes separately from the everyday credentials.
3. Claim `@typograph/cli` with a minimal `0.0.0` placeholder package through an
   interactive, 2FA-protected publish. The placeholder should contain no
   executable, lifecycle script, dependency, or Typograph runtime. This is the
   only bootstrap publish because npm cannot configure staging for a package
   that does not exist.
4. Delete any npm automation token created for earlier experiments. An
   interactive npm session may be used for maintenance; no long-lived token is
   stored in GitHub.
5. In the `@typograph/cli` package settings, add a GitHub Actions trusted
   publisher with these exact values:

   | Setting              | Value                    |
   | -------------------- | ------------------------ |
   | Organization or user | `jpollard-cs`            |
   | Repository           | `typograph`              |
   | Workflow filename    | `release-cli.yml`        |
   | Environment          | `npm-release`            |
   | Allowed command      | `npm stage publish` only |

6. Set package publishing access to **Require two-factor authentication and
   disallow tokens**. Do not grant the trust relationship permission to run
   `npm publish`.

The workflow pins npm CLI `11.18.0` and verifies the registry tarball's SHA-512
before using it. Updating that client is a reviewed dependency change and must
observe the repository's seven-day quarantine period.

## One-time GitHub setup

1. Audit every branch, tag, and pull-request ref before changing visibility.
   Rotate any credential that ever entered Git regardless of whether the history
   will be retained. A force-push alone does not remove cached views or GitHub's
   read-only pull-request refs. Use an audited fresh repository for a genuinely
   clean public root, or follow GitHub's
   [sensitive-data removal procedure](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
   when preserving the existing repository is important.
2. Make the release repository public before the first tagged release.
3. Create an environment named `npm-release` with the maintainer as a required
   reviewer. Restrict deployments to protected release tags. As a single-
   maintainer project, leave self-review available or the release will have no
   eligible approver.
4. Add a repository ruleset for `v*` tags that prevents modification or deletion
   and limits tag creation to the maintainer.
5. Keep `main` protected, require the quick CI checks, and require pull requests
   for changes to `.github/workflows/release-cli.yml`.
6. Confirm the `SOCKET_SECURITY_API_KEY` Actions secret is configured. Tagged
   releases fail if Socket cannot run.

The environment approval is not the final publish approval. It authorizes the
short-lived OIDC job to attest and stage the artifact. npm's separate 2FA
approval is what makes the package public.

## Prepare a candidate

1. Set `packages/cli/package.json` to the intended stable version and merge all
   release changes to `main`.
2. Run **Release CLI** manually on that exact commit. A manual dispatch never
   receives OIDC permissions and cannot publish.
3. Download the `typograph-cli-release-candidate` workflow artifact. Copy
   [UAT.md](UAT.md) into a release-tracking issue or another immutable release
   record, then record the commit, tarball filename, size, and SHA-256 there. Do
   not commit the completed checklist after producing the candidate because that
   would create a different source commit.
4. Complete UAT against that tarball. Any change to the commit or tarball creates
   a new candidate and requires affected checks to be repeated.

For a local candidate after the CLI has been built:

```bash
COMMIT=$(git rev-parse HEAD)
CREATED_AT=$(git show -s --format=%cI "$COMMIT")
pnpm run release:cli:prepare \
  --output release-candidate \
  --commit "$COMMIT" \
  --ref "$(git branch --show-current)" \
  --created-at "$CREATED_AT"
pnpm run release:cli:verify \
  --directory release-candidate \
  --commit "$COMMIT" \
  --ref "$(git branch --show-current)" \
  --created-at "$CREATED_AT"
```

The create use case refuses to replace an existing output directory. Remove an
obsolete local candidate deliberately before preparing another one.

## Attest and stage

After UAT approval, create `v<package version>` on the approved commit and push
it. Prefer a signed tag when local signing is configured. The tagged workflow:

1. Confirms the tag exactly matches the package version and points to a commit on
   the default branch.
2. Repeats validation, security scans, the build, and packed-package browser
   tests.
3. Recreates the candidate deterministically and displays its SHA-256.
4. Waits for approval on the `npm-release` environment.
5. Verifies the candidate again without checking out or executing repository
   code in the OIDC-enabled job.
6. Attests the tarball's build provenance and associates the SPDX SBOM with that
   same tarball.
7. Runs `npm stage publish` through the configured trusted publisher.

Approve the GitHub environment only when the displayed tarball SHA-256 matches
the UAT sign-off.

## Review and publish

Use npm CLI 11.15 or newer with an interactive maintainer session:

```bash
npm stage list @typograph/cli
npm stage view <stage-id>
npm stage download <stage-id>
shasum -a 256 typograph-cli-<version>.tgz
gh attestation verify typograph-cli-<version>.tgz \
  --repo jpollard-cs/typograph
gh attestation verify typograph-cli-<version>.tgz \
  --repo jpollard-cs/typograph \
  --predicate-type https://spdx.dev/Document/v2.3
```

Compare the downloaded tarball with the UAT-approved SHA-256 and inspect its
contents. If everything matches, publish it with proof of presence:

```bash
npm stage approve <stage-id>
```

npm prompts for 2FA. If the candidate is wrong, run `npm stage reject
<stage-id>` and prepare a new candidate. Never try to replace a published
version.

## Post-release verification

Download the public package independently and verify the registries rather than
reusing the build directory:

```bash
npm pack @typograph/cli@<version>
gh attestation verify typograph-cli-<version>.tgz \
  --repo jpollard-cs/typograph
gh attestation verify typograph-cli-<version>.tgz \
  --repo jpollard-cs/typograph \
  --predicate-type https://spdx.dev/Document/v2.3
```

Install the exact version into a clean temporary project and run `npm audit
signatures` to verify npm registry signatures and provenance. Then create the
GitHub release from the verified tag and attach the workflow's tarball, SPDX
JSON, `SHA256SUMS`, and `release-manifest.json` files.

The npm trusted-publishing and staged-publishing requirements are maintained in
the [official npm documentation](https://docs.npmjs.com/trusted-publishers/) and
[staged-publishing guide](https://docs.npmjs.com/staged-publishing/). GitHub's
verification behavior is documented in its
[artifact attestation guide](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations).
