import { BookOpen, ExternalLink, Github, Home } from 'lucide-react'

const sections = [
  { id: 'get-started', label: 'Get started' },
  { id: 'documents', label: 'Documents' },
  { id: 'commands', label: 'CLI commands' },
  { id: 'type-systems', label: 'Type systems' },
  { id: 'portability', label: 'Portability' },
  { id: 'compatibility', label: 'Compatibility' },
  { id: 'security', label: 'Security' },
  { id: 'release-status', label: 'Release status' },
] as const

const commands = [
  ['new', 'Create a canonical Typograph JSON document.'],
  ['validate', 'Validate a canonical document or supported legacy input.'],
  ['format', 'Check or write deterministic JSON formatting.'],
  ['migrate', 'Convert supported legacy data to the current schema.'],
  ['open', 'Run this installed version of the local browser editor.'],
  ['view', 'Run this installed version of the read-only browser viewer.'],
  ['bundle', 'Embed resolved data-only type definitions into one document.'],
  ['eject', 'Create a read-only, self-contained offline HTML file.'],
] as const

function SectionNav() {
  return (
    <nav aria-label="Documentation sections">
      {sections.map((section) => (
        <a key={section.id} href={`#${section.id}`}>
          {section.label}
        </a>
      ))}
    </nav>
  )
}

function CommandTable() {
  return (
    <div className="docs-table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Command</th>
            <th scope="col">Purpose</th>
          </tr>
        </thead>
        <tbody>
          {commands.map(([command, purpose]) => (
            <tr key={command}>
              <th scope="row">
                <code>typograph {command}</code>
              </th>
              <td>{purpose}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function DocsPage() {
  return (
    <div className="docs-page">
      <header className="docs-header">
        <div className="docs-header-inner">
          <a className="docs-brand" href="../?landing=true" aria-label="Typograph home">
            <BookOpen aria-hidden="true" size={21} />
            <span>Typograph</span>
            <strong>Docs</strong>
          </a>
          <div className="docs-header-actions">
            <a href="../?landing=true">
              <Home aria-hidden="true" size={17} />
              Editor
            </a>
            <a
              className="docs-icon-link"
              href="https://github.com/jpollard-cs/typograph"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Typograph source on GitHub"
              title="GitHub"
            >
              <Github aria-hidden="true" size={19} />
            </a>
          </div>
        </div>
      </header>

      <div className="docs-mobile-nav">
        <details>
          <summary>On this page</summary>
          <SectionNav />
        </details>
      </div>

      <div className="docs-layout">
        <aside className="docs-sidebar">
          <p>Version 0.1</p>
          <SectionNav />
        </aside>

        <main className="docs-content">
          <section id="get-started">
            <p className="docs-kicker">Version 0.1 release candidate</p>
            <h1>Local diagrams, pinned runtime</h1>
            <p className="docs-lede">
              Typograph documents are source-controlled JSON data. Pin the CLI version that opens
              them so a future website release cannot silently change your project runtime.
            </p>
            <div className="docs-note" role="note">
              <strong>Pre-release:</strong> The package name and version below are the intended
              first release. npm publication remains blocked until maintainer UAT is approved.
            </div>
            <pre>
              <code>{`npm install --save-dev --save-exact @typograph/cli@0.1.0
npx typograph new architecture.typograph.json --title "System architecture"
npx typograph open architecture.typograph.json`}</code>
            </pre>
          </section>

          <section id="documents">
            <h2>Documents</h2>
            <p>
              A canonical <code>.typograph.json</code> file contains graph data, configuration,
              optional type dependencies, and compatibility metadata. It does not contain the editor
              runtime. Keep it beside the code or documentation it describes.
            </p>
            <ul>
              <li>Review deterministic JSON changes in normal pull requests.</li>
              <li>Open the same data in the website or a project-pinned CLI.</li>
              <li>Validate it with the Apache-2.0 JSON Schema from the CLI package.</li>
              <li>Retain ownership and licensing control over your document data.</li>
            </ul>
            <pre>
              <code>{`npx typograph validate architecture.typograph.json
npx typograph format architecture.typograph.json --check`}</code>
            </pre>
          </section>

          <section id="commands">
            <h2>CLI commands</h2>
            <p>
              Commands use assets packaged with the installed CLI. Ordinary document operations do
              not fetch a runtime or upload diagram data.
            </p>
            <CommandTable />
            <p>
              Run <code>npx typograph &lt;command&gt; --help</code> for command-specific options.
            </p>
          </section>

          <section id="type-systems">
            <h2>Type systems</h2>
            <p>
              Type packs and task profiles are declarative JSON artifacts. Typograph validates them
              as data and does not execute package code while resolving them.
            </p>
            <pre>
              <code>{`npx typograph types validate service.typograph-types.json
npx typograph profiles validate architecture.typograph-profile.json
npx typograph types install service.typograph-types.json
npx typograph profiles install architecture.typograph-profile.json
npx typograph types lock create .
npx typograph types resolve . --frozen-lockfile`}</code>
            </pre>
            <p>
              Project sources live in <code>typograph.config.json</code>. Exact versions, source
              locations, and integrity digests are recorded in <code>typograph.lock.json</code>.
              Project artifacts take precedence over user-installed artifacts; frozen resolution
              rejects missing, ambiguous, or tampered inputs.
            </p>
            <p>
              Installation copies exact validated bytes into user scope without invoking a package
              manager or plugin. Lock creation refuses an existing file. Run{' '}
              <code>typograph types lock refresh .</code> when intentionally recording changed
              artifacts.
            </p>
          </section>

          <section id="portability">
            <h2>Portability</h2>
            <h3>Bundle portable data</h3>
            <p>
              <code>bundle</code> resolves external type definitions and writes a new one-file JSON
              document. The source document is not modified and provenance remains recorded.
            </p>
            <pre>
              <code>{`npx typograph bundle architecture.typograph.json --frozen-lockfile`}</code>
            </pre>
            <h3>Eject portable HTML</h3>
            <p>
              <code>eject</code> writes a read-only HTML viewer with the document, JavaScript,
              styles, and fonts embedded. It opens from <code>file://</code> and its content
              security policy blocks runtime network access.
            </p>
            <pre>
              <code>{`npx typograph eject architecture.typograph.json \\
  --frozen-lockfile --strict-portable`}</code>
            </pre>
            <div className="docs-note docs-note-warning" role="note">
              <strong>Licensing boundary:</strong> The release candidate still embeds AGPL-covered
              viewer code. A separately licensed portable runtime is required before the stable
              release so sharing an exported diagram does not create unintended core-license
              obligations.
            </div>
          </section>

          <section id="compatibility">
            <h2>Compatibility</h2>
            <p>
              Documents declare a schema version and minimum runtime version. The CLI rejects a
              document that requires a newer runtime instead of guessing how to interpret it. Keep
              the exact CLI dependency in source control and update it deliberately.
            </p>
            <pre>
              <code>{`npx typograph validate architecture.typograph.json --json
npx typograph migrate legacy.json --write`}</code>
            </pre>
          </section>

          <section id="security">
            <h2>Security</h2>
            <ul>
              <li>
                <code>open</code> and <code>view</code> bind to the loopback interface and use a
                random session token.
              </li>
              <li>The read-only viewer exposes no document write endpoint.</li>
              <li>Editor saves are schema-validated and written atomically.</li>
              <li>
                <code>--frozen-lockfile</code> verifies configured type artifacts and integrity
                digests.
              </li>
              <li>
                <code>--strict-portable</code> rejects URL-like document strings before creating an
                offline HTML export.
              </li>
            </ul>
            <p>
              Report vulnerabilities privately through the repository's{' '}
              <a href="https://github.com/jpollard-cs/typograph/security/advisories/new">
                security advisory form
                <ExternalLink aria-hidden="true" size={14} />
              </a>
              .
            </p>
          </section>

          <section id="release-status">
            <h2>Release status</h2>
            <p>
              Version 0.1 is a release candidate, not a completed public release. Automated tests
              cover the packed CLI in Chromium, Firefox, and WebKit. The exact tarball must still
              pass maintainer UAT, and the portable runtime must be separated before npm
              publication.
            </p>
            <p>
              Track implementation and review in the{' '}
              <a href="https://github.com/jpollard-cs/typograph/pulls">
                open pull requests
                <ExternalLink aria-hidden="true" size={14} />
              </a>
              .
            </p>
          </section>
        </main>
      </div>

      <footer className="docs-footer">
        <span>Typograph documentation</span>
        <a href="https://github.com/jpollard-cs/typograph/blob/main/LICENSING.md">Licensing</a>
        <a href="https://github.com/jpollard-cs/typograph/blob/main/TRADEMARKS.md">Trademarks</a>
      </footer>
    </div>
  )
}
