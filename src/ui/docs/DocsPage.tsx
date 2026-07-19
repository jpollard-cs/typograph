import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'

import editorOverviewImage from './assets/editor-overview.jpg'
import layoutThemeControlsImage from './assets/layout-theme-controls.jpg'
import mobileEditorActionsImage from './assets/mobile-editor-actions.jpg'
import nodeEditorPreviewImage from './assets/node-editor-preview.jpg'
import richNodeDocumentationImage from './assets/rich-node-documentation.jpg'
import typeIconManagementImage from './assets/type-icon-management.jpg'
import { DocumentationFooter, DocumentationHeader } from './DocumentationChrome'
import { MergeWalkthrough } from './MergeWalkthrough'
import { PluginProtocolDraft } from './PluginProtocolDraft'

const sections = [
  { id: 'get-started', label: 'Get started' },
  { id: 'product-tour', label: 'Product tour' },
  { id: 'documents', label: 'Documents' },
  { id: 'rich-content', label: 'Rich node content' },
  { id: 'commands', label: 'CLI commands' },
  { id: 'document-merge', label: 'Document merge' },
  { id: 'type-systems', label: 'Type systems' },
  { id: 'plugin-protocol', label: 'Plugin protocol' },
  { id: 'portability', label: 'Portability' },
  { id: 'compatibility', label: 'Compatibility' },
  { id: 'security', label: 'Security' },
  { id: 'release-status', label: 'Release status' },
] as const

interface TourSlide {
  readonly alt: string
  readonly body: string
  readonly height: number
  readonly id: string
  readonly label: string
  readonly orientation: 'landscape' | 'portrait'
  readonly src: string
  readonly title: string
  readonly tone: 'coral' | 'mint' | 'rose' | 'sky' | 'violet'
  readonly width: number
}

const tourSlides = [
  {
    id: 'canvas',
    label: 'Canvas',
    title: 'A canvas for the whole system.',
    body: 'Navigate a connected architecture, filter it, change layouts, and keep the document controls within reach.',
    alt: 'Typograph editor showing a connected system map and document controls',
    src: editorOverviewImage,
    width: 960,
    height: 640,
    orientation: 'landscape',
    tone: 'mint',
  },
  {
    id: 'live-editing',
    label: 'Live editing',
    title: 'Edit and preview in one place.',
    body: 'Write Markdown and Mermaid together while the rendered documentation stays visible beside the source.',
    alt: 'Typograph node editor with Markdown source and rendered Mermaid preview side by side',
    src: nodeEditorPreviewImage,
    width: 960,
    height: 640,
    orientation: 'landscape',
    tone: 'violet',
  },
  {
    id: 'node-docs',
    label: 'Node docs',
    title: 'Give every node real depth.',
    body: 'Open a node as a focused document with headings, lists, code, and interactive Mermaid diagrams.',
    alt: 'Typograph rich node documentation modal with responsibilities and a Mermaid flowchart',
    src: richNodeDocumentationImage,
    width: 960,
    height: 640,
    orientation: 'landscape',
    tone: 'sky',
  },
  {
    id: 'types',
    label: 'Types & icons',
    title: 'Manage types and icons.',
    body: 'Create reusable visual vocabularies with labels, colors, styles, and a searchable icon library.',
    alt: 'Typograph node type manager showing a searchable library of configurable icons',
    src: typeIconManagementImage,
    width: 960,
    height: 640,
    orientation: 'landscape',
    tone: 'rose',
  },
  {
    id: 'layouts',
    label: 'Layouts & theme',
    title: 'Change the view, not the data.',
    body: 'Switch algorithms, directions, routing, backgrounds, and themes without changing the underlying document.',
    alt: 'Typograph View menu showing graph layout algorithms, edge routing, backgrounds, and themes',
    src: layoutThemeControlsImage,
    width: 960,
    height: 640,
    orientation: 'landscape',
    tone: 'coral',
  },
  {
    id: 'mobile',
    label: 'Mobile',
    title: 'Edit the graph on the fly.',
    body: 'Large touch controls open focused menus for adding, connecting, grouping, and managing nodes from a phone-sized browser.',
    alt: 'Typograph mobile editor with a system map, large touch controls, and the quick actions menu open',
    src: mobileEditorActionsImage,
    width: 390,
    height: 844,
    orientation: 'portrait',
    tone: 'mint',
  },
] as const satisfies readonly TourSlide[]

type TourSlideId = (typeof tourSlides)[number]['id']

function ProductTourCarousel() {
  const [activeId, setActiveId] = useState<TourSlideId>('canvas')
  const activeIndex = tourSlides.findIndex((slide) => slide.id === activeId)
  if (activeIndex < 0) throw new Error(`Product tour invariant failed for '${activeId}'`)

  const activeSlide = tourSlides[activeIndex]
  if (!activeSlide) throw new Error(`Product tour index invariant failed for '${activeIndex}'`)

  const move = (offset: -1 | 1) => {
    const nextIndex = (activeIndex + offset + tourSlides.length) % tourSlides.length
    const nextSlide = tourSlides[nextIndex]
    if (!nextSlide) throw new Error(`Product tour index invariant failed for '${nextIndex}'`)
    setActiveId(nextSlide.id)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      move(-1)
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      move(1)
    }
  }

  return (
    <div
      className="docs-carousel"
      role="region"
      aria-label="Typograph editor tour"
      aria-roledescription="carousel"
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <div
        className={`docs-carousel-stage docs-carousel-${activeSlide.orientation} docs-carousel-tone-${activeSlide.tone}`}
      >
        <div className="docs-carousel-media" id="docs-carousel-slide">
          <img
            key={activeSlide.id}
            src={activeSlide.src}
            alt={activeSlide.alt}
            width={activeSlide.width}
            height={activeSlide.height}
            data-orientation={activeSlide.orientation}
          />
        </div>
        <button
          type="button"
          className="docs-carousel-control docs-carousel-previous"
          onClick={() => move(-1)}
          aria-label="Previous screenshot"
          title="Previous screenshot"
        >
          <ChevronLeft aria-hidden="true" size={22} />
        </button>
        <button
          type="button"
          className="docs-carousel-control docs-carousel-next"
          onClick={() => move(1)}
          aria-label="Next screenshot"
          title="Next screenshot"
        >
          <ChevronRight aria-hidden="true" size={22} />
        </button>
      </div>

      <div className="docs-carousel-caption" aria-live="polite" aria-atomic="true">
        <div>
          <span>
            {String(activeIndex + 1).padStart(2, '0')} /{' '}
            {String(tourSlides.length).padStart(2, '0')}
          </span>
          <h3>{activeSlide.title}</h3>
        </div>
        <p>{activeSlide.body}</p>
      </div>

      <nav className="docs-carousel-rail" aria-label="Choose a product screenshot">
        {tourSlides.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            className={slide.id === activeId ? 'active' : ''}
            aria-pressed={slide.id === activeId}
            aria-controls="docs-carousel-slide"
            onClick={() => setActiveId(slide.id)}
          >
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            {slide.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

const commandGroups = [
  {
    commands: [
      ['new', 'Create a Typograph JSON document.'],
      ['validate', 'Validate a Typograph document or supported legacy input.'],
      ['format', 'Check or write deterministic JSON formatting.'],
      ['migrate', 'Convert supported legacy data to the current schema.'],
    ],
    title: 'Document data',
  },
  {
    commands: [
      ['diff', 'Compare portable documents by stable graph identity.'],
      ['merge', 'Perform a validated three-way merge from a common ancestor.'],
    ],
    title: 'Review and merge',
  },
  {
    commands: [
      ['open', 'Run the local browser editor packaged with this CLI.'],
      ['view', 'Run the packaged read-only browser viewer.'],
    ],
    title: 'Local editor and viewer',
  },
  {
    commands: [
      ['bundle', 'Embed resolved data-only type definitions into one document.'],
      ['eject', 'Create a read-only, self-contained offline HTML file.'],
    ],
    title: 'Portable artifacts',
  },
  {
    commands: [
      ['render mermaid', 'Render Mermaid source to PNG with Typograph Mermaid and ELK support.'],
    ],
    title: 'Image rendering',
  },
] as const

const dataChartExample = `\`\`\`typograph-chart
{
  "version": "1.0",
  "type": "line",
  "title": "Deployments",
  "description": "Successful deployments by week.",
  "axes": {
    "x": { "label": "Week" },
    "y": { "label": "Deployments" }
  },
  "labels": ["Week 1", "Week 2", "Week 3"],
  "series": [
    { "id": "production", "label": "Production", "values": [12, 18, 21] },
    { "id": "staging", "label": "Staging", "values": [20, 24, 29] }
  ]
}
\`\`\``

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

function CommandTable({
  commands,
  title,
}: {
  commands: ReadonlyArray<readonly [string, string]>
  title: string
}) {
  return (
    <div className="docs-command-group">
      <h3>{title}</h3>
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
    </div>
  )
}

export function DocsPage() {
  return (
    <div className="docs-page">
      <DocumentationHeader area="Docs" />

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
            <h1>Local diagrams that travel with the work</h1>
            <p className="docs-lede">
              Typograph documents are portable JSON files you can keep wherever they fit your
              workflow. Open them directly on the web, or put them in source control beside the
              system they explain and include the CLI in a project&apos;s developer setup so
              contributors can easily view, edit, validate, and update them as the work evolves.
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

          <section id="product-tour" className="docs-product-tour">
            <p className="docs-kicker">Inside the editor</p>
            <h2>See the system and the reasoning.</h2>
            <p className="docs-tour-lede">
              Move from a whole-system map to the documentation inside one node without leaving the
              browser. The same document can carry diagrams, decisions, notes, code, and reusable
              visual conventions.
            </p>
            <ProductTourCarousel />
          </section>

          <section id="documents">
            <h2>Documents</h2>
            <p>
              A <code>.typograph.json</code> file contains graph data, configuration, optional type
              dependencies, and compatibility metadata. It does not contain the editor runtime. Keep
              it beside the project material it describes, including code or documentation, so
              related changes can travel through the same commits and pull requests.
            </p>
            <ul>
              <li>Review deterministic JSON changes in normal pull requests.</li>
              <li>Open the same data in the website or the local CLI.</li>
              <li>Validate it with the published JSON Schema included in the CLI package.</li>
              <li>Retain ownership and licensing control over your document data.</li>
            </ul>
            <pre>
              <code>{`npx typograph validate architecture.typograph.json
npx typograph format architecture.typograph.json --check`}</code>
            </pre>
          </section>

          <section id="rich-content">
            <h2>Rich node content</h2>
            <p>
              Node descriptions combine Markdown, highlighted code, Mermaid diagrams, and validated
              data charts. The editor and rendered preview stay side by side, while a focused
              details view gives the finished document more room.
            </p>
            <h3>Data charts</h3>
            <p>
              Use a <code>typograph-chart</code> fence for interactive bar or line charts. The
              source remains versioned JSON inside the document; the renderer loads only when a
              valid chart block is present.
            </p>
            <pre>
              <code>{dataChartExample}</code>
            </pre>
            <p>
              Series controls are real checkboxes, arrow keys move through chart values, and an
              expandable semantic table exposes the complete data. Validation errors identify the
              field or invariant to fix. Version 1.0 accepts no remote data, expressions, arbitrary
              HTML, or user-supplied scripts.
            </p>
            <p>
              Charts support up to eight series and 96 labels, with total limits of 240 bar values
              or 768 line values. These bounds keep previews responsive on phone-sized layouts;
              larger datasets can be split into focused charts.
            </p>
            <p>
              Browse the dedicated <a href="../plugins/#data-chart">plugin catalog</a> for a product
              screenshot, the complete portability boundary, and the distinction between
              Typograph&apos;s document protocol and its Chart.js rendering adapter.
            </p>
          </section>

          <section id="commands">
            <h2>CLI commands</h2>
            <p>
              Commands use assets packaged with the installed CLI. Ordinary document operations do
              not fetch a runtime or upload diagram data.
            </p>
            {commandGroups.map((group) => (
              <CommandTable key={group.title} commands={group.commands} title={group.title} />
            ))}
            <p>
              Run <code>npx typograph &lt;command&gt; --help</code> for command-specific options.
            </p>
            <h3>Semantic review and merge</h3>
            <p>
              Compare graph entities by stable ID and combine independent changes from two branches.
              Separate edits to Markdown paragraphs and fenced blocks merge line by line. A
              conflicted merge produces no document output; it can write a data-only review report
              with actionable paths, overlapping Markdown hunks, and the exact input digests
              instead.
            </p>
            <pre>
              <code>{`npx typograph diff before.typograph.json after.typograph.json --check
npx typograph merge \\
  --base ancestor.typograph.json \\
  --ours current.typograph.json \\
  --theirs incoming.typograph.json \\
  --output merged.typograph.json \\
  --report merged.typograph.merge.json`}</code>
            </pre>
            <p>
              Merge exits <code>0</code> after an automatic merge, <code>1</code> when review is
              required, and <code>2</code> for invalid input or an operational failure. Use{' '}
              <code>--check</code> to classify without writing a document and <code>--json</code>{' '}
              for typed automation output.
            </p>
            <p>
              <a href="#document-merge">Walk through the document model and merge decisions</a>{' '}
              before adding the commands to a source-control workflow.
            </p>
            <h3>Mermaid to PNG</h3>
            <p>
              Render a standalone Mermaid source file with the same Mermaid and ELK layout support
              used by the editor. The command runs in an installed Chromium-based browser, keeps
              source data on the machine, and leaves an existing image untouched.
            </p>
            <pre>
              <code>{`npx typograph render mermaid request-flow.mmd \\
  --output request-flow.png --theme neutral --scale 2`}</code>
            </pre>
            <p>
              Use <code>--background transparent</code> for compositing, <code>--json</code> for
              automation, or <code>--browser &lt;path&gt;</code> when browser discovery needs help.
              Syntax failures include a machine-readable diagnostic and a source excerpt.
            </p>
          </section>

          <section id="document-merge" className="docs-architecture-guide">
            <div className="docs-architecture-intro">
              <p className="docs-kicker">Semantic JSON</p>
              <h2>How document merging works</h2>
              <p className="docs-tour-lede">
                Typograph compares graph entities by stable identity, combines independent changes
                from a shared ancestor, and validates the complete graph before producing document
                output. Move through the model from portable data to CLI review evidence.
              </p>
            </div>
            <MergeWalkthrough />
            <p className="docs-spec-links">
              Formal definitions:{' '}
              <a href="https://github.com/jpollard-cs/typograph/blob/main/docs/spec/typograph-document-2.0.md">
                portable document 2.0
                <ExternalLink aria-hidden="true" size={14} />
              </a>{' '}
              and{' '}
              <a href="https://github.com/jpollard-cs/typograph/blob/main/docs/spec/typograph-merge-1.0.md">
                semantic merge 1.0
                <ExternalLink aria-hidden="true" size={14} />
              </a>
              .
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
              reports missing, ambiguous, or tampered inputs.
            </p>
            <p>
              Installation copies exact validated bytes into user scope without invoking a package
              manager or plugin. Lock creation writes a new file;{' '}
              <code>typograph types lock refresh .</code> records intentional artifact changes.
            </p>
          </section>

          <section id="plugin-protocol" className="docs-architecture-guide">
            <div className="docs-architecture-intro">
              <p className="docs-kicker">Extension architecture</p>
              <h2>Plugin mutation protocol</h2>
              <p className="docs-tour-lede">
                The proposed SDK keeps stateful plugins behind typed host commands. Plugins can
                express intent and react to committed domain events without receiving mutable access
                to the graph aggregate or weakening its invariants.
              </p>
            </div>
            <PluginProtocolDraft />
            <h3>Golden path: data-chart visualization</h3>
            <p>
              The built-in data chart is the first read-only visualization contribution. It pairs a
              strict decoder with a lazy renderer behind a host-owned fenced-language registry.
              Plugin IDs and language claims are unique; a collision returns a typed registration
              conflict instead of silently choosing by load order.
            </p>
            <p>
              Documents contain only the chart data and language name. They cannot name a package,
              fetch renderer code, invoke lifecycle hooks, or gain graph mutation capabilities by
              being previewed.
            </p>
            <p>
              See the <a href="../plugins/">plugin catalog and trust model</a> for the live example,
              provider attribution, strict portability contract, and proposed third-party identity
              verification.
            </p>
            <p className="docs-spec-links">
              Proposed contracts:{' '}
              <a href="https://github.com/jpollard-cs/typograph/blob/main/docs/spec/plugin-mutation-1.0-draft.md">
                plugin mutation protocol 1.0 draft
                <ExternalLink aria-hidden="true" size={14} />
              </a>{' '}
              and{' '}
              <a href="https://github.com/jpollard-cs/typograph/blob/main/docs/spec/markdown-visualization-1.0-draft.md">
                Markdown visualization protocol 1.0 draft
                <ExternalLink aria-hidden="true" size={14} />
              </a>
              .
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
              security policy blocks runtime network access. Readers can select nodes to open their
              Markdown, Mermaid diagrams, and built-in data charts.
            </p>
            <pre>
              <code>{`npx typograph eject architecture.typograph.json \\
  --frozen-lockfile --strict-portable`}</code>
            </pre>
            <p>
              <code>--strict-portable</code> additionally scans the bundled document and refuses to
              write output when any string contains a URL-like external reference. This is a
              conservative offline dependency-closure check, so prose containing a URL can also be
              rejected. It does not attest a publisher, judge whether content is trustworthy, or
              sandbox executable code.
            </p>
          </section>

          <section id="compatibility">
            <h2>Compatibility</h2>
            <p>
              Documents declare a schema version and minimum runtime version. The CLI reports a
              compatibility error when a document requires a newer runtime instead of guessing how
              to interpret it. Teams that need reproducible project tooling can record an exact CLI
              dependency in source control.
            </p>
            <pre>
              <code>{`npx typograph validate architecture.typograph.json --json
npx typograph migrate legacy.json --write`}</code>
            </pre>
          </section>

          <section id="security">
            <h2>Security</h2>
            <h3>Runtime boundaries</h3>
            <ul>
              <li>
                <code>open</code> and <code>view</code> bind to the loopback interface and use a
                random session token.
              </li>
              <li>
                <code>render mermaid</code> uses verified packaged assets, a tokenized loopback
                session, a temporary browser profile, restrictive browser policy, and Chromium's
                native process sandbox.
              </li>
              <li>The read-only viewer exposes no document write endpoint.</li>
              <li>Editor saves are schema-validated and written atomically.</li>
              <li>
                <code>--frozen-lockfile</code> verifies configured type artifacts and integrity
                digests.
              </li>
              <li>
                <code>--strict-portable</code> rejects URL-like bundled-document strings before
                output; it is an offline closure check rather than provenance or sandboxing.
              </li>
            </ul>
            <h3>Software supply chain</h3>
            <ul>
              <li>
                Dependency installs use a frozen lockfile and digest-pinned package manager. Newly
                published versions wait seven days, registry trust cannot silently downgrade, exotic
                transitive sources are blocked, and dependency lifecycle scripts require explicit
                review.
              </li>
              <li>
                CI pins GitHub Actions to immutable commit SHAs, disables persisted checkout
                credentials, runs advisory checks and Socket supply-chain analysis, and requires
                Socket for tagged releases.
              </li>
              <li>
                CLI packaging derives third-party notices from the bundled dependency inventory and
                fails when a license expression has not been reviewed.
              </li>
              <li>
                Release candidates are built and browser-tested without publishing credentials. The
                exact SHA-256-bound tarball receives an SPDX 2.3 SBOM and GitHub attestations in a
                separate no-checkout OIDC job, then waits in npm staging for maintainer approval
                with 2FA.
              </li>
            </ul>
            <p>
              Read the repository's{' '}
              <a href="https://github.com/jpollard-cs/typograph/blob/main/SECURITY.md">
                security policy
                <ExternalLink aria-hidden="true" size={14} />
              </a>{' '}
              and{' '}
              <a href="https://github.com/jpollard-cs/typograph/blob/main/docs/RELEASING.md">
                release process
                <ExternalLink aria-hidden="true" size={14} />
              </a>
              . Report vulnerabilities privately through the repository's{' '}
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
              cover the packed CLI in Chromium, Firefox, and WebKit. Maintainer UAT and portable
              runtime separation remain release gates before npm publication.
            </p>
            <p>
              Package licenses, third-party notices, and extension boundaries are maintained with
              the source repository and included in published distributions.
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

      <DocumentationFooter />
    </div>
  )
}
