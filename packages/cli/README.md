# @typograph/cli

Local-first tools for portable Typograph diagrams.

```bash
npm install --save-dev --save-exact @typograph/cli@0.1.0
npx typograph new architecture.typograph.json
npx typograph validate architecture.typograph.json
npx typograph open architecture.typograph.json
```

The package bundles its command runtime and has no install scripts or runtime
package dependencies. Ordinary commands do not download code or diagram data.

## Document data

```text
typograph new <file> [--title <title>]
typograph validate <file> [--json]
typograph format <file> (--check | --write)
typograph migrate <file> [--to 2.0.0] [--write] [--discard-history]
```

## Local editor and viewer

```text
typograph open <file> [--readonly] [--no-open] [--port <port>]
typograph view <file> [--no-open] [--port <port>]
```

## Review and merge

```text
typograph diff <before> <after> [--check] [--json]
typograph merge --base <file> --ours <file> --theirs <file>
  (--output <file> | --check) [--report <file>] [--json]
```

`diff` compares nodes, edges, node types, dependency locks, templates, and
extension data by semantic identity instead of array index. Ordinary differences
exit successfully; `--check` uses the conventional diff exit codes: `0` for
identical, `1` for different, and `2` for invalid input or an operational failure.

`merge` performs a three-way merge from an explicit common ancestor. Independent
changes are written to a new canonical document; the command never replaces an
existing output. Separate edits to node Markdown paragraphs or fenced blocks are
combined with a bounded line-aware merge. Overlapping Markdown hunks remain
typed conflicts with base, ours, and theirs line ranges. When review is required,
exit code `1` is returned and no document is written. `--report` then creates a
data-only conflict report with the candidate, typed conflicts, notices, absolute
input paths, and SHA-256 digests of the exact input bytes. Invalid input and
operational failures exit `2`.

`--check` classifies a merge without writing a document. A report is created only
when conflicts exist. Merge and diff do not load or execute plugin hooks.

## Portable artifacts

```text
typograph bundle <file> [-o <file>] [--frozen-lockfile]
typograph eject <file> [-o <file>] [--frozen-lockfile] [--strict-portable]
```

`open` launches the packaged editor and saves validated changes atomically back
to the selected file. `view` serves the same document without any write
endpoint or editing controls. Both commands bind to `127.0.0.1` on a random
port by default, expose only packaged runtime assets and the selected document,
and never upload the diagram. The browser runtime intentionally excludes the
Tron audio mode and its media asset.

`bundle` resolves data-only type packs and embeds their effective node type
definitions into a new `.bundled.typograph.json` document. Exact pack versions
and integrity digests remain recorded as provenance. `--frozen-lockfile`
requires the project configuration and artifacts to match `typograph.lock.json`.

`eject` produces one read-only HTML file containing the installed CLI version's
minified viewer, styles, fonts, and bundled validated document. It opens directly
from `file://`, makes no runtime network requests, and lets the reader download
the embedded Typograph JSON. Selecting a node opens its rich Markdown details,
including Mermaid and built-in data-chart blocks. Mermaid ELK diagrams fall back
to the bundled Dagre layout, and `tron-music` renders as visual-only Tron without
audio. `--strict-portable` conservatively rejects any URL-like string in the
bundled document before writing output. That check makes external document
references explicit; it can also reject harmless prose containing a URL. The
HTML runtime is already embedded and its content security policy blocks network
requests. Strict portable mode is an offline dependency-closure check, not
publisher attestation, a malware verdict, or a substitute for sandboxing.

Both commands create new outputs and refuse to overwrite existing files. The
source document is never modified.

## Image rendering

```text
typograph render mermaid <file> [-o <file>]
  [--theme default|dark|forest|neutral|base]
  [--background white|black|transparent|#RRGGBB]
  [--scale 1|2|3|4] [--browser <path>] [--json]
```

`render mermaid` creates a PNG from a standalone Mermaid source file. Flowcharts
use the same bundled ELK layout support as the editor unless the source explicitly
selects another layout. The default output is `<source-name>.png` beside the
source, with a white background and 2x scale. Existing output is rejected before
the browser starts and is never overwritten.

Rendering uses a locally installed Chromium-based browser. The CLI discovers
Chrome, Chromium, Edge, or Brave, or accepts `TYPOGRAPH_CHROMIUM_PATH` and
`--browser <path>`. It serves only integrity-checked packaged assets through a
tokenized `127.0.0.1` session, uses an isolated temporary browser profile, keeps
Chromium's process sandbox enabled, and does not upload Mermaid source. Syntax
failures include line information, a source excerpt, and a structured error when
`--json` is selected.

## Type packs and profiles

```text
typograph types validate <file> [--json]
typograph types install <file> [--json]
typograph types lock create [directory] [--no-user] [--json]
typograph types lock refresh [directory] [--no-user] [--json]
typograph types resolve [directory] [--frozen-lockfile] [--no-user] [--json]
typograph profiles validate <file> [--json]
typograph profiles install <file> [--json]
```

Type packs and profiles are bounded, data-only JSON artifacts. Installation
copies the exact validated bytes into the operating system's Typograph user-data
directory. It never invokes a package manager, install hook, plugin, or remote
source. An existing artifact at the same ID and version is a conflict and is not
replaced.

`types lock create` fails if `typograph.lock.json` already exists. `types lock
refresh` requires an existing lock, resolves current artifacts without using the
old lock as its answer, and atomically replaces it only if the file has not
changed concurrently. Lockfiles record exact versions, source identities, and
SHA-256 integrity digests. Commit project configuration and lockfiles together.

Licenses and notices for the runtime and CLI dependencies bundled into this
dependency-free package are included in `THIRD_PARTY_LICENSES/`. Packaging
fails closed when a dependency introduces an unreviewed license expression.

The CLI and its bundled editor/viewer code are licensed under
`AGPL-3.0-or-later`. The document JSON Schema in `schema/` is independently
licensed under Apache-2.0. A self-contained HTML export currently embeds
AGPL-covered viewer code; extracting a permissively licensed portable runtime is
a stable-release gate documented in the repository's `LICENSING.md`.
