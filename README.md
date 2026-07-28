# Typograph

Typograph is a local-first diagram editor. Portable JSON documents contain data,
not an application runtime, so they can travel with the systems and material
they explain and remain reviewable in source control.

## Features

- **Portable JSON**: Open, edit, validate, diff, and merge data-only documents
- **Multiple Auto-Layout Algorithms**: Choose from layered, force-directed, radial, tree, and more via ELK
- **Theme Support**: Light, dark, neutral, blueprint, and pastel themes with device-aware defaults
- **Background Options**: Dots, lines, cross-hatch, or plain backgrounds
- **Mermaid Diagrams**: Embedded Mermaid diagrams with theme support in node descriptions
- **Data Charts**: Validated interactive bar and line charts embedded as portable JSON in Markdown
- **Flexible Edge Routing**: Orthogonal, polyline, or splines edge routing
- **Layout Direction**: Control flow direction (left-to-right, top-to-bottom, etc.)
- **Custom Node Types**: Define and manage your own node types with colors and icons
- **LocalStorage Autosave**: Automatic recovery of unsaved work

## CLI

Use the CLI to work with documents locally, automate reviews, and create portable
artifacts:

```bash
npm install --save-dev --save-exact @typograph/cli@0.1.0
npx typograph new architecture.typograph.json
npx typograph open architecture.typograph.json
npx typograph view architecture.typograph.json
npx typograph diff architecture.before.json architecture.typograph.json --check
npx typograph bundle architecture.typograph.json --frozen-lockfile
npx typograph eject architecture.typograph.json --frozen-lockfile --strict-portable
npx typograph render mermaid request-flow.mmd --output request-flow.png
```

`open` serves the packaged editor on a token-protected loopback URL and saves
validated changes atomically. `view` has no write endpoint. `bundle` materializes
data-only type-pack dependencies, while `eject` creates a single offline,
read-only HTML viewer. None of these commands upload the document.

`render mermaid` turns standalone Mermaid source into PNG using the same bundled
ELK layout support as the editor. It runs in a locally installed Chromium-based
browser, reports actionable syntax diagnostics, and never overwrites an existing
image.

`diff` and three-way `merge` understand stable graph identities and validate the
complete result before writing a new file. Teams may install an exact CLI version
with their developer dependencies when they want reproducible project tooling.

See [`packages/cli/README.md`](packages/cli/README.md) for the complete command
contract and security boundaries.

Shareable type packs and task profiles remain declarative JSON. Install them in
user scope, then create and commit a deterministic project lock:

```bash
npx typograph types install ./types/platform.typograph-types.json
npx typograph profiles install ./profiles/architecture.typograph-profile.json
npx typograph types lock create .
npx typograph types resolve . --frozen-lockfile
```

`types lock create` refuses an existing lockfile. Use the distinct
`types lock refresh` command when intentionally recording changed artifact bytes.
Neither installation nor resolution fetches packages or executes artifact code.

The versioned user documentation is published alongside the application at
<https://jpollard-cs.github.io/typograph/docs/>.

## Development

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm run dev
```

Development uses Node 22.22.1 or newer within the range declared in
`package.json`, plus the exact pnpm release pinned there. Then open
http://localhost:5173.

Build and run the unpublished CLI directly from this checkout:

```bash
pnpm run build:cli:local
pnpm cli:local --help
pnpm cli:local validate path/to/document.typograph.json
```

This executes the built package artifact without publishing or globally linking
it. The [three-way merge UAT lab](examples/merge-uat/README.md) includes a
20-node ancestor, compatible offline edits, deliberate conflict variants, and a
complete command walkthrough.

## Testing

```bash
pnpm test:ci
pnpm test:e2e:smoke
```

## Architecture Decisions

- [ADR 0001: Portable Documents, Versioned Runtime, and CLI](docs/adr/0001-portable-documents-versioned-runtime-and-cli.md)

## Themes and Appearance

### Themes

Choose from 5 built-in themes via **View → Theme**:

- **Light**: Clean light background with dark text (default)
- **Dark**: Dark background with light text for reduced eye strain
- **Neutral**: Balanced neutral tones for professional documents
- **Blueprint**: Engineering blueprint style for technical diagrams
- **Pastel**: Soft pastel colors for creative work

The theme is automatically detected from your device preferences and can be overridden. All theme selections persist to localStorage and are included in exported JSON files.

### Theme Contrast Checks

When adding or tuning a theme, run:

```bash
pnpm run test:theme-contrast
```

This enforces minimum contrast for node text (default, remote, and kind-based styles) and Mermaid text/background pairs across all built-in themes.

### Backgrounds

Select your preferred background pattern via **View → Background**:

- **Dots**: Dotted grid (default)
- **Lines**: Line grid for precise alignment
- **Cross**: Crosshatch pattern for engineering diagrams
- **None**: Plain background for presentations

### Mermaid Themes

Embedded Mermaid diagrams support their own themes via **View → Mermaid Theme**:

- Default, Dark, Forest, Neutral, or Base
- Automatically renders in node descriptions when using \`\`\`mermaid code blocks

### Data Charts

Use a `typograph-chart` fenced block in a node description to render a bar or
line chart from strict, versioned JSON. The built-in contribution lazy-loads its
renderer, returns actionable validation failures in the preview, and includes
series checkboxes, arrow-key value navigation, and an on-demand semantic table.
The website, CLI-served runtime, and ejected viewer share the same implementation.

See the
[Markdown visualization protocol draft](docs/spec/markdown-visualization-1.0-draft.md)
for the data contract, resource limits, and extension boundaries.

## Auto-Layout Options

### Layout Algorithms

Access via **View → Algorithm**:

- **Layered** (default): Hierarchical layered layout for workflows
- **Force**: Force-directed layout for networks and relationships
- **Radial**: Hub-and-spoke layout for centralized architectures
- **Tree**: Strict tree layout for hierarchies
- **MRTree**: Multi-root tree for forests
- **Box**: Compact box layout
- **Stress**: Stress-minimization layout for general graphs

### Layout Direction

Control flow direction via **View → Direction**:

- **Left to Right** (default): Natural reading order
- **Top to Bottom**: Good for org charts
- **Right to Left**: Reverse processes
- **Bottom to Top**: Dependency trees

### Edge Routing

Choose edge routing style via **View → Edge Routing**:

- **Orthogonal** (default): Right-angle routing, clean and professional
- **Polyline**: Multi-segment straight lines
- **Splines**: Curved routing for organic diagrams

## Security & Dependency Checks

The committed pnpm policy quarantines newly published versions for seven days,
checks registry trust, blocks unreviewed dependency scripts, and rejects exotic
transitive sources. Use the lockfile-backed local tools instead of `npx`:

```bash
pnpm run security          # Workflow pins and advisory databases
pnpm run security:socket   # Socket scan (token required locally)
```

See [SECURITY.md](SECURITY.md) for private vulnerability reporting and
[CONTRIBUTING.md](CONTRIBUTING.md) for the full dependency policy.

## Typograph document format

Canonical files use `kind: "typograph.document"` (usually `.typograph.json`). See
`src/core/document/schema.ts` and the published JSON Schema. The website and CLI also accept
legacy `orchestrator.graph` JSON via migration.

A document includes:

- `schemaVersion` / `createdWith` / optional `minimumRuntimeVersion`
- `configuration`: appearance and layout
- `snapshot`: current graph state (nodes and edges)
- optional `typeDependencies`, `templates`, `metadata`, and `extensions`

The in-session `events` log (undo/redo) lives on the runtime graph only and is **not** part of
exported `.typograph.json`. **Purge Event Log** snapshots the current state and clears events.

File-menu export:

- **Export Typograph Document** → canonical `typograph.document` (`.typograph.json`)

Open documents via **Open Typograph Document...** (accepts `.typograph.json` and legacy `.json`).

## Shareable document links (`?url=`)

The website can open a remote Typograph document from a query parameter (pointer
model — not a base64/hash payload in the URL):

`https://<site>/?url=<encoded-https-url>&integrity=sha256-<base64>&node=<id>&block=mermaid:0&theme=dark&embed=1`

Security constraints (enforced in `src/core/share/`):

- **HTTPS only**, exact host allowlist (`raw.githubusercontent.com`,
  `gist.githubusercontent.com`), no embedded credentials
- Final redirect URL is re-checked against the same allowlist
- Body size is capped with the shared document byte limit; HTML content types
  and HTML-looking bodies are rejected
- Optional `integrity` (`sha256-…`) is verified with Web Crypto when provided
- **Type packs are never auto-fetched** from URLs inside the document; only the
  single allowlisted document URL is retrieved. Packs must already be embedded
  or opened locally

Optional focus / presentation params:

- `node` — select a stable node id and open the document panel after load
- `block` — `mermaid:N` or `typograph-chart:N` (0-based index of that language in
  the node Markdown), or `Lstart` line fallback; missing targets soft-fail
- `theme` — `light` | `dark`
- `cvd` — `default` | `red-green` | `blue-yellow` (existing preference values)
- `embed=1` — chrome-light iframe mode (UI only; does not relax fetch rules)

Use **File → Open from URL…** / **Copy share link…** for the same allowlisted
flow without editing the address bar. Build links with `buildShareLink` in
`src/core/share`.

### Markdown / visualization copy and download

In the description preview, Mermaid and data-chart visualizations expose local
export actions (no network):

- **PNG**: rasterizes the canonical figure (chart + legend for data charts;
  diagram for Mermaid). Plugins opt in via the visualization `exportImage` API.
- **Copy markdown table** / **Download CSV**: data charts only; built from series
  data helpers, not from DOM scraping.

## Preferences Hierarchy

Settings are loaded in this priority order:

1. **Chart JSON**: Theme and settings from imported/loaded files
2. **LocalStorage**: User preferences saved in browser
3. **Device Preference**: System dark/light mode detection
4. **Default Fallback**: Light theme, dots background, layered layout

## Extension Points

### Custom Node Types

Define new node types in the **Manage Node Types** / **Manage Types** panel:

- Set custom colors and icons
- Add Font Awesome icons or emoji
- Import `.typograph-types.json` packs; immutable pack snapshots are embedded in
  `extensions['@typograph/type-system']` with thin `typeDependencies` locks
- Disable types, override appearance, remove packs, and export overlay JSON
  without rewriting pack bytes
- Effective `configuration.nodeTypes` are rematerialized from packs + overlay

### Plugin System

Typograph contains an internal plugin registry for built-in export and import
formats. The stable, separately licensed third-party plugin SDK has not shipped
yet. See `docs/PLUGIN_ARCHITECTURE.md` for the current internal architecture and
`docs/adr/0002-licensing-extension-and-portability-boundaries.md` for the public
plugin boundary decision.

**Built-in Plugins:**

- JSON open/export for canonical Typograph documents (`.typograph.json`)
- Data-chart Markdown visualization (strict JSON bar and line charts)

Standalone HTML eject remains a separate CLI/portable path; the website File menu
no longer offers a misleading “Snapshot HTML” export.

**Example Plugins:**
Example plugins are available in `src/core/plugins/examples/` for reference:

- Mermaid export plugin (demonstrates custom export format)

### Demo Features

For GitHub Pages and demo builds, additional features can be enabled using environment variables:

```bash
# Enable demo plugins (Mermaid export, etc.)
VITE_ENABLE_DEMO_PLUGINS=true pnpm run dev

# Or build with demo features
VITE_ENABLE_DEMO_PLUGINS=true pnpm run build
```

When enabled, example plugins are automatically registered and appear in the File menu.

### Schema Extensions

The schema is designed for extension:

- See `src/core/graphSchema.ts` for comprehensive JSDoc hints
- All enums and types include AI/Copilot-friendly documentation
- Add custom fields to node `data` or `metadata`

## Licensing

The editor and CLI are licensed under `AGPL-3.0-or-later`. The published document
JSON Schema is licensed separately under Apache-2.0 so independent tools can
interoperate with Typograph documents. Typograph does not claim ownership of
user-authored diagrams or type data.

See [LICENSING.md](LICENSING.md) for the package boundaries and commercial
licensing model, and [TRADEMARKS.md](TRADEMARKS.md) for use of the Typograph name
and logo. The contributor agreement, portable-runtime license, and maintainer
[UAT sign-off](docs/UAT.md) remain public release gates. Maintainers should use
the [trusted release procedure](docs/RELEASING.md) for CLI candidates,
attestations, and npm staging.

---

Deployed at: https://jpollard-cs.github.io/typograph/
