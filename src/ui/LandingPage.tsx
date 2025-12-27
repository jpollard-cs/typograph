import React from 'react'
import './landing.css'
import { DemoDiagram } from './DemoDiagram'

type Props = {
    onLaunch: () => void
}

export function LandingPage({ onLaunch }: Props) {
    return (
        <div className="landing-page">
            <header className="landing-header">
                <div className="logo">Typograph</div>
                <a href="https://github.com/jpollard-cs/typograph" className="btn-outline" style={{ padding: '8px 16px', fontSize: '14px' }}>
                    GitHub
                </a>
            </header>

            <main className="hero">
                <h1>
                    Visual Orchestration
                    <span>for AI Agents</span>
                </h1>
                <p>
                    Design, visualize, and document your AI architectures with a local-first,
                    event-sourced diagram editor. No servers, no lock-in.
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

            <section className="demo-section">
                <h2 className="demo-title">See it in action</h2>
                <p className="demo-subtitle">
                    Explore an interactive example showing how to visualize an AI agent orchestration architecture
                </p>
                <div className="demo-container">
                    <DemoDiagram />
                </div>
            </section>

            <section className="features">
                <div className="feature-card">
                    <div className="feature-icon">⚡️</div>
                    <h3>Local First</h3>
                    <p>Everything runs in your browser. Your data stays on your machine, persisted automatically.</p>
                </div>
                <div className="feature-card">
                    <div className="feature-icon">🔄</div>
                    <h3>Event Sourced</h3>
                    <p>Every change is recorded. Undo/redo infinitely and replay the history of your diagram.</p>
                </div>
                <div className="feature-card">
                    <div className="feature-icon">📝</div>
                    <h3>Rich Documentation</h3>
                    <p>Embed Mermaid diagrams, Markdown, and live code snippets directly into your nodes.</p>
                </div>
            </section>

            <footer className="footer">
                <p>Built with React Flow, Vite, and ❤️ by Jordan.</p>
            </footer>
        </div>
    )
}
