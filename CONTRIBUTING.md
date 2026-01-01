# Contributing Guide

## Development Setup

1. **Clone and install:**

   ```bash
   git clone https://github.com/jpollard-cs/typograph.git
   cd typograph
   npm install
   ```

2. **Husky hooks will auto-install:**
   ```bash
   npm run prepare
   ```

## Pre-Commit Hooks

Every commit runs:

1. 🔒 **Security scan** (Socket.dev)
2. 🎨 **Auto-format code** (Prettier)

**If any check fails, the commit is blocked.**

Note: Linting is not run in pre-commit hooks to avoid blocking commits on existing codebase issues. However, linting is enforced in CI, and you can run `npm run lint:fix` to auto-fix linting issues before committing.

### Bypassing Hooks (Emergency Only)

```bash
git commit --no-verify
```

**⚠️ Warning:** CI will still enforce all checks. Use only in emergencies.

## Available Scripts

### Development

```bash
npm run dev          # Start dev server
npm run build        # Build for production (runs validation)
npm run preview      # Preview production build
```

### Validation

```bash
npm run validate     # Run all checks (security, typecheck, lint, format, test)
npm run typecheck    # TypeScript type checking
npm run lint         # ESLint (check only)
npm run lint:fix     # ESLint (auto-fix)
npm run format       # Prettier (auto-fix)
npm run format:check # Prettier (check only)
npm run test         # Run tests in watch mode
npm run test:unit    # Run tests once
npm run test:ci      # Run tests with coverage
```

### Security

```bash
npm run security         # Socket.dev audit (strict)
npm run security:report  # Generate detailed security report
```

## Code Style

### Auto-Fixed on Commit

- ✅ Code formatted with Prettier

Note: Run `npm run lint:fix` manually to auto-fix linting issues like unused imports and import ordering.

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

### TypeScript

- Use strict mode
- Avoid `any` (use `unknown` or generics)
- Prefer `interface` over `type` for objects
- Use `const` assertions for immutable data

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
   - Security scan
   - Type check
   - Lint check
   - Format check
   - Tests
   - Build

5. **All checks must pass before merge.**

## Security

### Socket.dev Scanning

All dependencies are scanned for:

- Known vulnerabilities
- Malware
- Install scripts (supply chain attacks)
- License violations
- Deprecated packages

### Blocked Actions

Commits/PRs are blocked if:

- High severity vulnerabilities detected
- Malware detected
- Install scripts in new dependencies
- Denied licenses (GPL, AGPL)

## Questions?

Open an issue or ask in discussions!
