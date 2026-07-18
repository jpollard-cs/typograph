# Typograph

Typograph is a local-first diagram editor. Canonical JSON documents contain data,
not an application runtime, so they remain reviewable in source control and can
be opened by a deliberately selected Typograph version.

## Features

- **Open/Save JSON** (event-sourced doc format with full undo/redo)
- **Multiple Auto-Layout Algorithms**: Choose from layered, force-directed, radial, tree, and more via ELK
- **Theme Support**: Light, dark, neutral, blueprint, and pastel themes with device-aware defaults
- **Background Options**: Dots, lines, cross-hatch, or plain backgrounds
- **Mermaid Diagrams**: Embedded Mermaid diagrams with theme support in node descriptions
- **Flexible Edge Routing**: Orthogonal, polyline, or splines edge routing
- **Layout Direction**: Control flow direction (left-to-right, top-to-bottom, etc.)
- **Custom Node Types**: Define and manage your own node types with colors and icons
- **LocalStorage Autosave**: Automatic recovery of unsaved work

## Version-pinned CLI

Install an exact CLI version in a project so normal commands never depend on the
website's current release:

```bash
npm install --save-dev --save-exact @typograph/cli@0.1.0
npx typograph new architecture.typograph.json
npx typograph open architecture.typograph.json
npx typograph view architecture.typograph.json
npx typograph bundle architecture.typograph.json --frozen-lockfile
npx typograph eject architecture.typograph.json --frozen-lockfile --strict-portable
```

`open` serves the packaged editor on a token-protected loopback URL and saves
validated changes atomically. `view` has no write endpoint. `bundle` materializes
data-only type-pack dependencies, while `eject` creates a single offline,
read-only HTML viewer. None of these commands upload the document.

See [`packages/cli/README.md`](packages/cli/README.md) for the complete command
contract and security boundaries.

## Development

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm run dev
```

Development uses Node 22.22.1 or newer within the range declared in
`package.json`, plus the exact pnpm release pinned there. Then open
http://localhost:5173.

## Testing

```bash
pnpm test:ci
pnpm test:e2e:smoke
```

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

## JSON format

See `orchestrator.schema.json` and `src/core/graphSchema.ts`.

The document includes:

- `theme`: Overall visual theme
- `configuration.appearance`: Background, node shapes, edge types, Mermaid theme
- `configuration.layout`: Algorithm, direction, edge routing, spacing
- `snapshot`: Current graph state (nodes and edges)
- `events`: Append-only event log for undo/redo

The `events` array is an append-only log; **Purge Event Log** snapshots the current state and clears events.

Two export modes:

- **Export JSON** → full doc (snapshot + events)
- **Export Snapshot** → clean snapshot (no events)

## Preferences Hierarchy

Settings are loaded in this priority order:

1. **Chart JSON**: Theme and settings from imported/loaded files
2. **LocalStorage**: User preferences saved in browser
3. **Device Preference**: System dark/light mode detection
4. **Default Fallback**: Light theme, dots background, layered layout

## Extension Points

### Custom Node Types

Define new node types in the **Manage Node Types** panel:

- Set custom colors and icons
- Add Font Awesome icons or emoji
- Types are saved in the document configuration

### Plugin System

Typograph supports a plugin architecture for custom export and import formats. See `docs/PLUGIN_ARCHITECTURE.md` for comprehensive documentation.

**Built-in Plugins:**

- JSON export/import with full event history
- HTML export for standalone viewing
- Snapshot export (current state without events)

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

---

Deployed at: https://jpollard-cs.github.io/typograph/
