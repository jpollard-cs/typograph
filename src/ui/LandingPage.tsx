import React from 'react'
import './landing.css'

type Props = {
  onLaunch: () => void
}

export function LandingPage({ onLaunch }: Props) {
  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="logo">Typograph</div>
        <a
          href="https://github.com/jpollard-cs/typograph"
          className="github-icon-link"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="View on GitHub"
        >
          <i className="fa-brands fa-github"></i>
        </a>
      </header>

      <main className="hero">
        <h1>
          Local-First Visually Editable Diagrams
          <span>Without Lock-In</span>
        </h1>
        <p>
          An open source, easily accessible diagram editor with a local-first approach. No servers, no lock-in.
        </p>
        <div className="cta-group">
          <button className="btn-primary" onClick={onLaunch}>
            Launch Editor
          </button>
          <a href="https://github.com/jpollard-cs/typograph" className="btn-outline">
            View Source
          </a>
        </div>
      </main>

      <section className="features">
        <div className="feature-card">
          <div className="feature-icon">⚡️</div>
          <h3>Local First</h3>
          <p>
            Everything runs in your browser. Your data can stay on your machine, persisted automatically.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🤝</div>
          <h3>Collaborative to the core.</h3>
          <p>
            The underlying data model is built on CRDTs simplifying the path to future real-time collaboration capabilities.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">📝</div>
          <h3>Rich Documentation</h3>
          <p>
            Embed Mermaid diagrams, Markdown, and code snippets directly into your nodes.
            Coming soon - embed local and remote Typographs in your nodes.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🧩</div>
          <h3>Extensible Plugin Architecture</h3>
          <p>
            Create your own node types, export formats, etc.. Hook into various events and add
            custom behaviors and validation.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🎨</div>
          <h3>Themes</h3>
          <p>
            Yes there's a dark mode!
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">⚙️</div>
          <h3>Customizable</h3>
          <p>
            Create and edit Typograph types right in the UI. 
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🛵</div>
          <h3>Portable</h3>
          <p>
            Easily export the graph to a lightweight JSON file with nodes, edges and custom types.
            Use the CLI to load those files back into an editable Typograph.
            Alternatively eject into a fully self-contained HTML file.
          </p>
        </div>
      </section>

      <footer className="footer">
        <p>Built with React Flow, Vite, Mermaid and ❤️.</p>
      </footer>
    </div>
  )
}
