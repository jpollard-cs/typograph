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
```

`open` launches the packaged editor and saves validated changes atomically back
to the selected file. `view` serves the same document without any write
endpoint or editing controls. Both commands bind to `127.0.0.1` on a random
port by default, expose only packaged runtime assets and the selected document,
and never upload the diagram. The browser runtime intentionally excludes the
Tron audio mode and its media asset.

Licenses and notices for the runtime and CLI dependencies bundled into this
dependency-free package are included in `THIRD_PARTY_LICENSES/`. Packaging
fails closed when a dependency introduces an unreviewed license expression.

Type-pack and profile validation commands are also included. Portable `bundle`
and self-contained `eject` output are being delivered as the next stacked
addition to this package.
