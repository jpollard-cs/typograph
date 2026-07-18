# Contributing to Typograph

Thank you for your interest in contributing to Typograph! This guide will help you get started.

## Development Setup

Typograph requires Node.js 22.22.1 or newer. The repository pins pnpm, including
the package-manager archive digest, so use Corepack instead of installing a
floating global pnpm version.

1. **Clone and install:**

   ```bash
   git clone https://github.com/jpollard-cs/typograph.git
   cd typograph
   corepack enable  # Enables pnpm via Node.js corepack
   pnpm install
   ```

2. **Husky hooks auto-install:**
   The `prepare` script runs automatically after `pnpm install`.

3. **Start development server:**
   ```bash
   pnpm dev
   ```

## Pre-Commit Hooks

Every commit automatically runs:

1. 🔒 **Workflow action policy checks**
2. 🔒 **Socket.dev scan** (when a local token is configured)
3. 📝 **Auto-fix linting** (ESLint) - removes unused imports, sorts imports
4. 🎨 **Auto-format code** (Prettier)
5. 🔎 **Type check** (TypeScript)
6. 🧪 **Run tests** (Vitest)

**If any check fails, the commit is blocked.**

### Bypassing Hooks (Emergency Only)

```bash
git commit --no-verify
```

**⚠️ Warning:** CI will still enforce all checks.

## Supply-Chain Security

Every install enforces the committed pnpm policy:

- Package versions must be at least seven days old.
- A package cannot silently downgrade its registry trust/provenance level.
- Transitive dependencies cannot use arbitrary Git or tarball sources.
- Dependency lifecycle scripts are denied unless explicitly reviewed.
- Workflow actions must use immutable full commit SHAs.

Do not weaken these controls to land an update. A time-sensitive exception must
name an exact package version, explain why it is needed in the pull request, and
be removed once the quarantine window has elapsed.

Workflow pin checks run locally and in CI without requiring network access.
Advisory checks and Socket's deeper scan are required in CI and available
locally on demand.

### Local Setup (Optional but Recommended)

1. **Sign up at Socket.dev:**
   - Go to https://socket.dev
   - Create free account
   - Navigate to Settings → API Keys
   - Copy your API key

2. **Configure API key:**

   **Option A - Shell Profile (Persistent):**

   ```bash
   # Add to ~/.bashrc, ~/.zshrc, or ~/.profile
   export SOCKET_CLI_API_TOKEN="your-api-key-here"

   # Reload shell
   source ~/.bashrc  # or ~/.zshrc
   ```

   **Option B - Project .env (Git-ignored):**

   ```bash
   # Create .env file (already in .gitignore)
   echo "SOCKET_CLI_API_TOKEN=your-api-key-here" > .env

   # Load before git commands
   source .env
   ```

   **Option C - Per-Command:**

   ```bash
   SOCKET_CLI_API_TOKEN=your-key git commit -m "message"
   ```

3. **Verify it works:**
   ```bash
   pnpm run security:socket
   # Should scan and show results
   ```

### What Socket.dev Scans For

- ✅ **Vulnerabilities** - Known CVEs in dependencies
- ✅ **Malware** - Malicious packages
- ✅ **Install scripts** - Suspicious post-install behavior
- ✅ **License violations** - GPL/AGPL detection
- ✅ **Typosquatting** - Similar package names
- ✅ **Unmaintained packages** - Abandoned dependencies

### Manual Security Check

Run anytime:

```bash
pnpm run security          # Workflow pins and npm advisory databases
pnpm run security:socket   # Socket supply-chain analysis (token required)
```

## Available Scripts

### Development

```bash
pnpm dev          # Start dev server
pnpm build        # Build for production (runs validation)
pnpm preview      # Preview production build
```

### Validation

```bash
pnpm validate     # Run all checks (typecheck, lint, format, test)
pnpm typecheck    # TypeScript type checking
pnpm lint         # ESLint (check only)
pnpm lint:fix     # ESLint (auto-fix)
pnpm format       # Prettier (auto-fix)
pnpm format:check # Prettier (check only)
pnpm test         # Run tests in watch mode
pnpm test:unit    # Run tests once
pnpm test:ci      # Run tests with verbose output
pnpm test:e2e:smoke # Run Playwright smoke tests (@smoke-tagged)
```

### E2E Smoke Test Convention

- Mark PR-blocking Playwright tests with Playwright test metadata: `{ tag: '@smoke' }`.
- Keep smoke tests focused on stable core flows (create, connect, clear/reset, key preferences).
- Put slower/flakier coverage in full e2e (weekly/manual workflow), not smoke.

### Security

```bash
pnpm run security           # Workflow pins and advisory checks
pnpm run security:ci        # CI security checks
pnpm run security:socket    # Socket supply-chain analysis
pnpm run security:workflows # Verify immutable action pins
```

## Code Style

### Auto-Fixed on Commit

- ✅ Unused imports removed
- ✅ Imports sorted alphabetically
- ✅ Code formatted with Prettier
- ✅ ESLint issues fixed (where possible)

### Import Order

```typescript
// 1. Node built-ins
import fs from 'fs'

// 2. External packages
import React from 'react'
import { z } from 'zod'

// 3. Internal modules
import { MyComponent } from '@/components'

// 4. Relative imports
import { helper } from './helper'
import type { MyType } from './types'
```

## Pull Request Process

### Contribution licensing

The core application and CLI are licensed under `AGPL-3.0-or-later`, and the
project intends to make separately negotiated commercial licenses available.
That model requires the project to retain commercial relicensing rights for all
core contributions.

The project has not yet published its contributor agreement. Until that simple
signing workflow is available, maintainers will not merge third-party code
contributions into the dual-licensed core. Issues, design feedback, testing, and
documentation feedback remain welcome. A Developer Certificate of Origin
sign-off may later be required for provenance, but it does not replace the
contributor agreement.

1. **Create a branch:**

   ```bash
   git checkout -b feature/my-feature
   ```

2. **Make changes and commit:**

   ```bash
   git commit -m "feat: add new feature"
   ```

   Pre-commit hooks run automatically.

3. **Push and create PR:**

   ```bash
   git push origin feature/my-feature
   ```

4. **CI checks run:**
   - Security scan (Socket.dev)
   - Type check
   - Lint check
   - Format check
   - Unit tests
   - E2E smoke tests (@smoke)
   - Build

5. **All checks must pass before merge.**

## Repository Secrets Setup (Maintainers)

To enable Socket.dev in CI, add the API key to GitHub Secrets:

1. Go to repository **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret**
3. Name: `SOCKET_SECURITY_API_KEY`
4. Value: Your Socket.dev API key
5. Click **Add secret**

All PRs will now be scanned for security issues.

## Questions?

Open an issue or ask in discussions!
