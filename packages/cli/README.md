# @typograph/cli

Version-pinned, local-first tools for portable Typograph diagrams.

```bash
npm install --save-dev --save-exact @typograph/cli@0.1.0
npx typograph new architecture.typograph.json
npx typograph validate architecture.typograph.json
npx typograph open architecture.typograph.json
```

The package bundles its command runtime and has no install scripts or runtime
package dependencies. Ordinary commands do not download code or diagram data.

## Document commands

```text
typograph new <file> [--title <title>]
typograph validate <file> [--json]
typograph format <file> (--check | --write)
typograph migrate <file> [--to 2.0.0] [--write] [--discard-history]
typograph open <file> [--readonly] [--no-open] [--port <port>]
typograph view <file> [--no-open] [--port <port>]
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
minified viewer, styles, fonts, and bundled canonical document. It opens directly
from `file://`, makes no runtime network requests, and lets the reader download
the canonical JSON. Mermaid ELK diagrams fall back to the bundled Dagre layout,
and `tron-music` renders as visual-only Tron without audio. `--strict-portable`
conservatively rejects any URL-like string in the document.

Both commands create new outputs and refuse to overwrite existing files. The
source document is never modified.

Licenses and notices for the runtime and CLI dependencies bundled into this
dependency-free package are included in `THIRD_PARTY_LICENSES/`. Packaging
fails closed when a dependency introduces an unreviewed license expression.

The CLI and its bundled editor/viewer code are licensed under
`AGPL-3.0-or-later`. The document JSON Schema in `schema/` is independently
licensed under Apache-2.0. A self-contained HTML export currently embeds
AGPL-covered viewer code; extracting a permissively licensed portable runtime is
a stable-release gate documented in the repository's `LICENSING.md`.

Type-pack and profile validation commands are also included.
