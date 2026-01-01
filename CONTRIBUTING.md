# Contributing to Typograph

Thank you for your interest in contributing to Typograph! This guide will help you get started.

## Development Setup

1. **Fork and clone the repository:**
   ```bash
   git clone https://github.com/your-username/typograph.git
   cd typograph
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start development server:**
   ```bash
   npm run dev
   ```

4. **Run tests:**
   ```bash
   npm run test
   ```

## Security Scanning (Optional)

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
- ℹ️  Shows info message about enabling scanning
- ⚠️  No security scanning

**CI/Pull Requests:**
- 🔒 Scanned automatically via Socket.dev GitHub Action
- ❌ Will fail if `SOCKET_SECURITY_API_KEY` not set in GitHub Secrets
- 🛡️  Blocks PRs with vulnerabilities
- ✅ Required for merge

### Manual Security Check

Run anytime:
```bash
npm run security        # Quick audit
npm run security:report # Detailed HTML report
```

## Development Workflow

1. Create a new branch for your feature or bugfix
2. Make your changes
3. Write or update tests as needed
4. Ensure all checks pass locally
5. Submit a pull request

## Code Style

This project uses automated formatting and linting. Your code will be automatically formatted when you commit.

## Pull Request Process

1. Update documentation if needed
2. Ensure all CI checks pass
3. Request review from maintainers
4. Address any feedback
5. Once approved, your PR will be merged

## Repository Secrets Setup (Maintainers)

To enable Socket.dev in CI, add the API key to GitHub Secrets:

1. Go to repository **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret**
3. Name: `SOCKET_SECURITY_API_KEY`
4. Value: Your Socket.dev API key
5. Click **Add secret**

All PRs will now be scanned for security issues.

## Questions?

If you have questions or need help, please open an issue or reach out to the maintainers.
