# Product Roadmap

This document outlines planned features for Typograph.

## ✅ Recently Completed

- **Schema-Driven Node Types** — Node icons/styling read from `configuration.nodeTypes` in the JSON document (no hardcoded defaults)

## 🚀 Upcoming Features

### CLI Tooling

- **Validation**: CLI command to validate `orchestrator.json` against the schema
- **Headless Export**: CLI command to export JSON snapshots and/or self-contained HTML/JS
- **Scaffolding**: `init` command to generate a default `orchestrator.json` config

### Plugin Architecture

- **Graph Traversal Utility** — BFS/DFS walker with visitor pattern for plugins
- **Constraint Enforcement** — Validate `allowCycles`, `maxNestingDepth` on graph changes
- **Transform Plugins** — Bulk operations/rules (e.g., rename all nodes of type X)
- **Plugin Manifest** — JSON-based plugin discovery (file drops or URLs)

### Collaboration & Integration

- **JSON-RPC Service Layer** — Wrap CollaborativeDiagramService for external access
- **WebSocket Transport** — Real-time multi-client collaboration
- **MCP Server Integration** — Expose graph to AI agents via Model Context Protocol
- **CI/CD Integration** — Run validation/export as part of build pipelines

### Theming

- **Centralized Theme Config** — Full app theming via JSON configuration

## Multi-Select Drag Support

**Feature**: Support dragging multiple selected items simultaneously

- Use bounding box of all selected items for attach/detach behavior
- Maintain relative positions during multi-drag
- Apply group containment logic to the entire selection

**Priority**: Future enhancement
**Status**: Roadmap
