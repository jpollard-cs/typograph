# Contributing to Typograph

Thank you for your interest in contributing to Typograph! This guide will help you get started.

## Development Setup

1. **Clone and install:**

   ```bash
   git clone https://github.com/jpollard-cs/typograph.git
   cd typograph
   npm install
   ```

2. **Husky hooks auto-install:**
   The `prepare` script runs automatically after `npm install`.

3. **Start development server:**
   ```bash
   npm run dev
   ```

## Pre-Commit Hooks

Every commit automatically runs:

1. 🔒 **Security scan** (Socket.dev, optional locally)
2. 📝 **Auto-fix linting** (ESLint) - removes unused imports, sorts imports
3. 🎨 **Auto-format code** (Prettier)
4. 🔎 **Type check** (TypeScript)
5. 🧪 **Run tests** (Vitest)

**If any check fails, the commit is blocked.**

### Bypassing Hooks (Emergency Only)

```bash
git commit --no-verify
```

**⚠️ Warning:** CI will still enforce all checks.

## Security Scanning (Optional Locally, Required in CI)

Socket.dev scanning is **optional for local development** but **required in CI**.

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
   export SOCKET_SECURITY_API_KEY="your-api-key-here"

   # Reload shell
   source ~/.bashrc  # or ~/.zshrc
   ```

   **Option B - Project .env (Git-ignored):**

   ```bash
   # Create .env file (already in .gitignore)
   echo "SOCKET_SECURITY_API_KEY=your-api-key-here" > .env

   # Load before git commands
   source .env
   ```

   **Option C - Per-Command:**

   ```bash
   SOCKET_SECURITY_API_KEY=your-key git commit -m "message"
   ```

3. **Verify it works:**
   ```bash
   npm run security
   # Should scan and show results
   ```

### What Socket.dev Scans For

- ✅ **Vulnerabilities** - Known CVEs in dependencies
- ✅ **Malware** - Malicious packages
- ✅ **Install scripts** - Suspicious post-install behavior
- ✅ **License violations** - GPL/AGPL detection
- ✅ **Typosquatting** - Similar package names
- ✅ **Unmaintained packages** - Abandoned dependencies

### If You Don't Set It Up

**Local commits:**

- ✅ Will still work (graceful fallback)
- ℹ️ Shows info message about enabling scanning
- ⚠️ No security scanning

**CI/Pull Requests:**

- 🔒 Scanned automatically via Socket.dev GitHub Action
- ❌ Will fail if `SOCKET_SECURITY_API_KEY` not set in GitHub Secrets
- 🛡️ Blocks PRs with vulnerabilities
- ✅ Required for merge

### Manual Security Check

Run anytime:

```bash
npm run security         # Quick audit
npm run security:report  # Detailed HTML report
```

## Available Scripts

### Development

```bash
npm run dev          # Start dev server
npm run build        # Build for production (runs validation)
npm run preview      # Preview production build
```

### Validation

```bash
npm run validate     # Run all checks (typecheck, lint, format, test)
npm run typecheck    # TypeScript type checking
npm run lint         # ESLint (check only)
npm run lint:fix     # ESLint (auto-fix)
npm run format       # Prettier (auto-fix)
npm run format:check # Prettier (check only)
npm run test         # Run tests in watch mode
npm run test:unit    # Run tests once
npm run test:ci      # Run tests with verbose output
```

### Security

```bash
npm run security         # Quick security audit
npm run security:ci      # CI security audit (strict)
npm run security:report  # Detailed HTML report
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
   - Tests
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
