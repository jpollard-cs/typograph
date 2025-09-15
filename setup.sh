# --- deploy-to-gh-pages.sh ---------------------------------------------------
# Use: paste this in your shell from the project root (already a git repo).
# It wires up an existing *private* GitHub repo and deploys to GitHub Pages.
# -----------------------------------------------------------------------------

set -euo pipefail

# ✏️ EDIT THESE TWO:
GITHUB_OWNER="jpollard-cs"
REPO="typograph"
# -----------------------------------------------------------------------------

# 0) Preconditions
command -v git >/dev/null || { echo "❌ git not found"; exit 1; }
command -v node >/dev/null || { echo "❌ node not found"; exit 1; }
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "❌ run from a git repo"; exit 1; }

# 1) Ensure main branch exists locally
if ! git show-ref --quiet refs/heads/main; then
  CURRENT_BRANCH=""
  # Attempt to get current branch if HEAD is resolvable
  if git rev-parse --verify --quiet HEAD; then
    CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD)
  fi

  git branch -M main

  if [ -n "${CURRENT_BRANCH}" ]; then
    echo "ℹ️  Renamed ${CURRENT_BRANCH} → main"
  else
    echo "ℹ️  Created main branch"
  fi
fi

# 2) Configure origin to the EXISTING private repo you created
REPO_URL_SSH="git@github.com:${GITHUB_OWNER}/${REPO}.git"
REPO_URL_HTTPS="https://github.com/${GITHUB_OWNER}/${REPO}.git"

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "${REPO_URL_SSH}" || git remote set-url origin "${REPO_URL_HTTPS}"
else
  git remote add origin "${REPO_URL_SSH}" || git remote add origin "${REPO_URL_HTTPS}"
fi

# 3) Merge the remote README commit safely (unrelated histories allowed)
git fetch origin || true
if git ls-remote --exit-code origin refs/heads/main >/dev/null 2>&1; then
  # If remote main exists, merge it (handles default README-only repo)
  git merge --allow-unrelated-histories -m "chore: merge remote main (README)" origin/main || true
fi

# 4) Ensure package scripts exist (adds build/dev if missing)
node - <<'NODE'
const fs = require('fs');
const pkgPath = 'package.json';
if (!fs.existsSync(pkgPath)) {
  console.error('❌ package.json not found. Create a Vite app first.');
  process.exit(1);
}
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.scripts = pkg.scripts || {};
if (!pkg.scripts.build) pkg.scripts.build = "vite build";
if (!pkg.scripts.dev && !pkg.scripts.start) pkg.scripts.dev = "vite";
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
console.log('✔ package.json scripts ensured');
NODE

# 5) Add Vite base config so assets resolve at /<repo>/
cat > vite.config.ts <<'EOF'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// IMPORTANT: base must match the repo name for GitHub Pages
const repo = process.env.VITE_REPO_NAME || 'REPO_NAME'

export default defineConfig({
  plugins: [react()],
  base: process.env.GITHUB_PAGES ? `/${repo}/` : '/',
})
EOF
# replace placeholder with your repo name
sed -i.bak "s/REPO_NAME/${REPO}/g" vite.config.ts && rm -f vite.config.ts.bak

# 6) GitHub Actions workflow to build & deploy to Pages
mkdir -p .github/workflows
cat > .github/workflows/deploy.yml <<'EOF'
name: Deploy to GitHub Pages
on:
  push:
    branches: [ main ]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: "pages"
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install deps
        run: |
          if [ -f package-lock.json ]; then
            npm ci
          else
            npm i
          fi

      - name: Build
        env:
          GITHUB_PAGES: 'true'
          VITE_REPO_NAME: '${{ github.event.repository.name }}'
        run: |
          npm run build
          # SPA fallback so deep links work on Pages
          cp -f dist/index.html dist/404.html || true

      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
EOF

# 7) Helpful README note (optional)
if [ -f README.md ]; then
  HOME_URL="https://${GITHUB_OWNER}.github.io/${REPO}/"
  printf "\n---\n\nDeployed at: %s\n" "$HOME_URL" >> README.md
fi

# 8) Commit & push
git add -A
git commit -m "chore: pages setup (vite base + gh actions)" || echo "ℹ️ nothing new to commit"
git push -u origin main

echo "🎉 Done. GitHub Action will build & deploy to:"
echo "    https://${GITHUB_OWNER}.github.io/${REPO}/"
echo "If the run doesn't start automatically, check Actions tab in the repo."
