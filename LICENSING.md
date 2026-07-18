# Typograph licensing

This document explains the repository's licensing boundaries. It does not
replace the license texts or create additional permissions.

## Core application and CLI

The Typograph editor, browser runtime, and `@typograph/cli` are licensed under
the GNU Affero General Public License, version 3 or any later version
(`AGPL-3.0-or-later`). See [`LICENSE`](LICENSE).

The AGPL permits commercial use. A party that distributes a covered modified or
combined work must provide the corresponding source under the AGPL. A party
that operates a modified version for users over a network must offer those users
the corresponding source. A copyright holder may separately offer alternative
commercial terms for code whose licensing rights that holder controls.

## Documents and schemas

Typograph does not claim ownership of diagrams, type definitions, profiles, or
other user-authored data merely because Typograph reads or writes it. The AGPL
only reaches program output when that output itself contains covered program
code.

The published Typograph document JSON Schema is licensed under Apache-2.0 so
independent and proprietary tools can validate and interoperate with Typograph
documents. Its license is included beside the schema in
`packages/cli/schema/LICENSE`.

## Plugins

The current in-process plugin registry is an internal application API and is
part of the AGPL-covered core. It is not yet the promised stable third-party
plugin boundary.

Before presenting a public plugin API as stable, Typograph will extract a
separately versioned plugin protocol and SDK under Apache-2.0. Independent
plugins that use only that public boundary may be distributed under terms
chosen by their authors. Modifications to Typograph itself remain governed by
the AGPL unless separately licensed.

## Portable HTML exports

A self-contained HTML export includes executable Typograph viewer code in
addition to the user's document. That runtime is currently covered by the AGPL.
The first stable CLI release is blocked on extracting and licensing a minimal
portable viewer runtime under permissive terms, or obtaining reviewed legal
language that provides equivalent output permissions. This keeps exported
documents portable without creating a broad exception around the editor or CLI.

## Contributions and commercial licensing

Dual licensing requires the project to retain the right to license every core
contribution commercially. Before external code contributions are merged, the
project will adopt a contributor agreement reviewed for that purpose. A
Developer Certificate of Origin alone does not grant relicensing rights.

Third-party dependencies remain governed by their own licenses. Their notices
are included with published packages where required.

## Trademarks

The software license does not grant rights to the Typograph name or logo. See
[`TRADEMARKS.md`](TRADEMARKS.md) for the project's trademark policy.
