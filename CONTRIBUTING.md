# Contributing Guide

## Development Setup

1. **Clone and install:**

   ```bash
   git clone https://github.com/jpollard-cs/typograph.git
   cd typograph
   npm install
   ```

2. **Husky hooks auto-install:**
   The `prepare` script runs automatically after `npm install`.

## Pre-Commit Hooks

Every commit automatically runs:

1. 📝 **Auto-fix linting** (ESLint) - removes unused imports, sorts imports
2. 🎨 **Auto-format code** (Prettier)
3. 🔎 **Type check** (TypeScript)
4. 🧪 **Run tests** (Vitest)

**If any check fails, the commit is blocked.**

### Bypassing Hooks (Emergency Only)

```bash
git commit --no-verify
```

**⚠️ Warning:** CI will still enforce all checks.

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
   - Type check
   - Lint check
   - Format check
   - Tests
   - Build

5. **All checks must pass before merge.**

## Questions?

Open an issue or ask in discussions!
