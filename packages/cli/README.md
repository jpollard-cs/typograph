# @typograph/cli

Version-pinned, local-first tools for portable Typograph diagrams.

```bash
npm install --save-dev --save-exact @typograph/cli@0.1.0
npx typograph new architecture.typograph.json
npx typograph validate architecture.typograph.json
```

The package bundles its command runtime and has no install scripts or runtime
package dependencies. Ordinary commands do not download code or diagram data.

## Document commands

```text
typograph new <file> [--title <title>]
typograph validate <file> [--json]
typograph format <file> (--check | --write)
typograph migrate <file> [--to 2.0.0] [--write] [--discard-history]
```

Type-pack and profile validation commands are also included. Browser-backed
`open` and `view`, followed by `bundle` and `eject`, are being delivered as
stacked additions to this package.
