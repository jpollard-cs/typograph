<!-- SPDX-License-Identifier: Apache-2.0 -->

# Typograph specifications

This directory contains the interoperable data and protocol specifications for
Typograph. They are intentionally separate from architectural decision records:
ADRs explain why Typograph chose a design, while these documents define behavior
that independent implementations can reproduce.

The key words **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT**, and **MAY** are
normative requirements when shown in uppercase.

## Specifications

- `typograph-document-2.0.md` defines the semantic contract layered on the
  `typograph.document` JSON Schema.
- `typograph-merge-1.0.md` defines deterministic diff, three-way merge, conflict,
  and report behavior.
- `plugin-mutation-1.0-draft.md` defines the proposed command, lifecycle-hook,
  and declarative merge boundaries for stateful third-party plugins.
- `markdown-visualization-1.0-draft.md` defines host-owned fenced-language
  registration, validation, rendering, and portability boundaries for visual
  Markdown extensions, including the built-in data chart.

Machine-readable JSON Schemas remain authoritative for wire structure. These
documents are authoritative for semantics that JSON Schema cannot express, such
as stable identity, uniqueness, references, ordering, and merge behavior.

These specifications use the Apache-2.0 terms carried in
`packages/cli/schema/LICENSE`, allowing independent and commercial
implementations of the data contracts without changing the license of the
Typograph editor or CLI.
