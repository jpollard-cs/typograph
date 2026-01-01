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
          <span>Without the Lock-In</span>
        </h1>
        <p>
          An open source, easily accessible diagram editor with a local-first, event-sourced
          approach. No servers, no lock-in.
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
            Everything runs in your browser. Your data can stay on your machine, persisted
            automatically.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🔄</div>
          <h3>Event Sourced</h3>
          <p>
            Every change is recorded. Undo/redo infinitely and replay the history of your diagram.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">📝</div>
          <h3>Rich Documentation</h3>
          <p>Embed Mermaid diagrams, Markdown, and live code snippets directly into your nodes.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">🧩</div>
          <h3>Extensible Plugin Architecture</h3>
          <p>
            Create your own node types, export formats, etc.. Hook into various events and add
            custom behaviors and validation.
          </p>
        </div>
      </section>

      <footer className="footer">
        <p>Built with React Flow, Vite, Mermaid and ❤️.</p>
      </footer>
    </div>
  )
}
