import { ExternalLink } from 'lucide-react'

import dataChartScreenshot from './assets/data-chart-plugin.jpg'
import { PluginProtocolDraft } from './PluginProtocolDraft'
import { DocumentationFooter, DocumentationHeader } from '../docs/DocumentationChrome'

const sections = [
  { id: 'catalog', label: 'Plugin catalog' },
  { id: 'data-chart', label: 'Data charts' },
  { id: 'syntax', label: 'Document syntax' },
  { id: 'protocol', label: 'Protocol' },
  { id: 'portability', label: 'Portability' },
  { id: 'identity', label: 'Plugin identity' },
  { id: 'golden-path', label: 'Developer path' },
] as const

const chartExample = `\`\`\`typograph-chart
{
  "version": "1.0",
  "type": "line",
  "title": "Release confidence",
  "description": "Confidence by delivery milestone.",
  "axes": {
    "x": { "label": "Milestone" },
    "y": { "label": "Confidence percent" }
  },
  "labels": ["Discover", "Shape", "Build", "Review", "Ship"],
  "series": [
    { "id": "team", "label": "Team", "values": [38, 55, 72, 88, 96] },
    { "id": "stakeholders", "label": "Stakeholders", "values": [24, 43, 61, 82, 93] }
  ]
}
\`\`\``

function PluginSectionNav() {
  return (
    <nav aria-label="Plugin documentation sections">
      {sections.map((section) => (
        <a key={section.id} href={`#${section.id}`}>
          {section.label}
        </a>
      ))}
    </nav>
  )
}

export function PluginsPage() {
  return (
    <div className="docs-page plugins-page">
      <DocumentationHeader area="Plugins" />

      <div className="docs-mobile-nav">
        <details>
          <summary>On this page</summary>
          <PluginSectionNav />
        </details>
      </div>

      <div className="docs-layout">
        <aside className="docs-sidebar">
          <p>Version 0.1</p>
          <PluginSectionNav />
        </aside>

        <main className="docs-content">
          <section id="catalog">
            <p className="docs-kicker">Extension catalog</p>
            <h1>Plugins</h1>
            <p className="docs-lede">
              Typograph owns the extension points and keeps portable documents data-only. The first
              built-in plugin turns strict JSON in Markdown into accessible, interactive charts
              everywhere Typograph renders a node.
            </p>
            <div className="docs-note" role="note">
              <strong>Current scope:</strong> Version 0.1 includes built-in contributions. Loading
              independently distributed plugin packages is a planned SDK capability, not an active
              document behavior.
            </div>
            <dl className="plugin-facts" aria-label="Data chart plugin facts">
              <div>
                <dt>Status</dt>
                <dd>Built in</dd>
              </div>
              <div>
                <dt>Capability</dt>
                <dd>Read-only visualization</dd>
              </div>
              <div>
                <dt>Surfaces</dt>
                <dd>Web, CLI, ejected HTML</dd>
              </div>
              <div>
                <dt>Network</dt>
                <dd>None</dd>
              </div>
            </dl>
          </section>

          <section id="data-chart" className="plugin-showcase-section">
            <p className="docs-kicker">Built-in plugin</p>
            <h2>Data charts</h2>
            <p>
              Add bounded bar and line charts to any node document. Series controls are native
              checkboxes, the plot exposes keyboard value navigation and an ARIA live region, and
              the complete dataset remains available as an expandable semantic table.
            </p>
            <figure className="plugin-screenshot">
              <img
                src={dataChartScreenshot}
                alt="Typograph node document preview showing an interactive release confidence line chart with two toggleable series"
                width="1280"
                height="720"
              />
              <figcaption>
                The built-in line chart rendered in the same focused node preview used by the
                editor.
              </figcaption>
            </figure>
            <ul>
              <li>Line and bar charts with one to eight stable series.</li>
              <li>Theme-owned colors plus non-color line and point patterns.</li>
              <li>No animation, remote data, expressions, callbacks, or arbitrary HTML.</li>
              <li>Actionable schema, invariant, and size diagnostics in the document preview.</li>
            </ul>
          </section>

          <section id="syntax">
            <h2>Document syntax</h2>
            <p>
              The <code>typograph-chart</code> fence and its strict JSON body are Typograph&apos;s
              versioned portable protocol. They are <strong>not</strong> Chart.js configuration.
              Documents cannot reach Chart.js options or execute JavaScript through this block.
            </p>
            <pre>
              <code>{chartExample}</code>
            </pre>
            <p>
              The host validates the complete object before loading a renderer. Unknown fields are
              rejected, every series needs a unique ID and one finite value per label, and the
              source remains readable when a runtime does not support the language or version.
            </p>
            <div className="plugin-provider-note">
              <h3>Rendering provider</h3>
              <p>
                Typograph&apos;s host adapter currently renders the validated model with Chart.js
                4.5.1, which is MIT licensed. Chart.js is an implementation provider, while the
                fenced document contract belongs to Typograph and remains isolated from that API.
              </p>
            </div>
          </section>

          <section id="protocol" className="docs-architecture-guide">
            <div className="docs-architecture-intro">
              <p className="docs-kicker">Extension architecture</p>
              <h2>Plugin protocol</h2>
              <p className="docs-tour-lede">
                Version 0.1 uses the read-only visualization boundary internally for built-in
                contributions such as data charts. Independently distributed packages, stateful
                commands, and lifecycle hooks are proposed SDK capabilities rather than shipped
                document behavior.
              </p>
            </div>
            <PluginProtocolDraft />
            <h3>Host-owned extension points</h3>
            <p>
              The proposed stateful boundary lets a trusted plugin express intent through typed
              commands and observe committed domain events. Typograph remains responsible for
              authorization, aggregate invariants, persistence, merge behavior, resource limits, and
              actionable rejection data.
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
            <p>
              Built-in chart code and assets ship with the installed runtime. The website,
              CLI-served editor and viewer, and self-contained HTML export all use the same decoder
              and lazy renderer; the document carries only the fenced JSON.
            </p>
            <h3>
              What <code>--strict-portable</code> means
            </h3>
            <p>
              For today&apos;s ejected viewer, strict portable mode requires the bundled document to
              contain no URL-like external resource references before Typograph writes the output.
              The resulting HTML embeds the document, viewer code, styles, fonts, Mermaid support,
              and built-in chart renderer, and its content security policy blocks runtime network
              requests.
            </p>
            <p>
              This is an offline dependency-closure check. It is not publisher attestation, a
              malware verdict, content validation beyond Typograph&apos;s schemas, or a substitute
              for sandboxing. The URL scan is intentionally conservative and can reject harmless
              text containing a URL.
            </p>
            <p>
              When third-party runtime plugins exist, strict portable export will require every
              needed plugin and asset to be embedded at an exact verified digest and to declare no
              required network, credential, or remote-service capability. An incompatible plugin
              will stop export with an actionable error rather than produce a partially portable
              file.
            </p>
          </section>

          <section id="identity">
            <h2>Third-party plugin identity</h2>
            <p>
              A plugin will not establish identity merely by declaring an ID. The planned trust
              model binds an exact artifact to an allowed publisher and keeps that decision outside
              portable documents.
            </p>
            <ol>
              <li>Record the exact version, content digest, and capability manifest in a lock.</li>
              <li>
                Verify signed publication provenance, preferably OIDC-backed Sigstore evidence tied
                to the expected repository and release workflow.
              </li>
              <li>
                Apply a user or workspace policy that explicitly trusts that publisher identity.
              </li>
              <li>Enforce declared capabilities and resource limits in the host at runtime.</li>
              <li>Support explicit upgrade, key rotation, revocation, and audit evidence.</li>
            </ol>
            <div className="docs-note docs-note-warning" role="note">
              <strong>Identity is not safety:</strong> A valid signature proves who published exact
              bytes. It does not prove those bytes are benign. Capability enforcement, isolation,
              review, and supply-chain monitoring remain separate controls.
            </div>
            <p>
              Opening a document never installs a plugin. A document may contain a recognized
              language and data, but plugin installation and trust remain deliberate host or
              workspace configuration.
            </p>
          </section>

          <section id="golden-path">
            <h2>Developer golden path</h2>
            <p>
              The data-chart contribution exercises the intended read-only plugin boundary: a stable
              plugin ID and fenced language, a synchronous decoder returning typed data or a
              diagnostic, and a lazy renderer that receives only the validated model. Duplicate
              plugin IDs or language claims are typed registration conflicts rather than load-order
              overrides.
            </p>
            <p>
              The protocol walkthrough separates this shipped read-only path from the proposed
              asynchronous command port. Preview, merge, diff, and validation remain deterministic
              and do not invoke lifecycle hooks.
            </p>
            <h3>Future CLI rendering</h3>
            <p>
              A planned host-owned render port will let installed visualization plugins declare
              bounded CLI output targets. This can cover static artifacts such as PNG and, where a
              contribution supports it, a self-contained visualization-only HTML file for embedded
              contexts. The host will own output paths, capability checks, resource limits,
              diagnostics, and offline packaging; a document will not select or install executable
              renderer code.
            </p>
          </section>
        </main>
      </div>

      <DocumentationFooter />
    </div>
  )
}
