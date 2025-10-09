# Diagram Manager (local-only)

Single React app for editing and laying out your Orchestrator diagram. No remote viewer, no server required.

## Features
- Open/Save JSON (event-sourced doc format)
- ELK auto-layout (layered, orthogonal)
- Custom node shapes + theme
- Undo/Redo on all changes (event cursor)
- Purge event log → compacts into a clean snapshot
- LocalStorage autosave (for recovery)

## Quickstart
```bash
# Node 20+ or 22 works great (npm 10+ included)
npm install
npm run dev
```

Then open http://localhost:5173. Use **Import JSON** to load an existing doc, or start from scratch and **Export JSON** when done.

## Security & Dependency checks
- Socket.dev (recommended):
  ```bash
  npx @socketsecurity/socket --ci
  ```
- npm audit:
  ```bash
  npm audit --production
  ```

## JSON format
See `orchestrator.schema.json` and `src/core/graphSchema.ts`.
The `events` array is an append-only log; **Purge Event Log** snapshots the current state and clears events.
Two export modes:
- **Export JSON** → full doc (snapshot + events)
- **Export Snapshot** → clean snapshot (no events)

## Notes
- Auto layout uses ELK with RIGHT direction and orthogonal edges.
- Minimap is pannable/zoomable; use toolbar to Fit.
- You can extend node shapes in `src/nodes/BoxNode.tsx` and add more palettes in `App.tsx`.


TODO: add ability to introspect interfaces and create node types for these automatically (and there could be ways to provide default styling and docs with mermaid diagram support)
---

Deployed at: https://jpollard-cs.github.io/typograph/
