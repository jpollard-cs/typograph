import { useEffect, useRef, useState } from 'react'

import { LandingBackground } from './LandingBackground'
import { TronAudioControls } from './TronAudioControls'
import './landing.css'

type Props = {
  onLaunch: () => void
  tronMusicUnlocked: boolean
}

export function LandingPage({ onLaunch, tronMusicUnlocked }: Props) {
  const backgroundRef = useRef<HTMLElement | null>(null)
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null)

  useEffect(() => {
    backgroundRef.current = document.querySelector('.landing-background')

    const isMobile =
      window.innerWidth < 768 ||
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)

    const parallaxScale = isMobile ? 0.72 : 1.0

    const handleScroll = () => {
      const scrollY = window.scrollY
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      const clampedScroll = Math.min(scrollY, maxScroll)

      if (backgroundRef.current) {
        backgroundRef.current.style.transform = `translateY(${clampedScroll * 0.4 * parallaxScale}px)`
      }
    }

    requestAnimationFrame(handleScroll)
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <div className="landing-page">
      <LandingBackground frequencyData={frequencyData} />

      {tronMusicUnlocked && (
        <TronAudioControls audioSrc="/tron_theme_audio.mp3" onFrequencyData={setFrequencyData} />
      )}

      <header className="landing-header">
        <div className="logo">Typograph</div>
        <div className="landing-header-actions">
          <a href="./docs/" className="landing-docs-link">
            Documentation
          </a>
          <a
            href="https://github.com/jpollard-cs/typograph"
            className="github-icon-link"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View on GitHub"
          >
            <i className="fa-brands fa-github"></i>
          </a>
        </div>
      </header>

      <main className="hero">
        <h1>
          Local-First Visually Editable Diagrams
          <span>Without Lock-In</span>
        </h1>
        <p>
          An open source, easily accessible diagram editor with a local-first approach. No servers,
          no lock-in.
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
          <div className="feature-icon">
            <i className="fa-solid fa-bolt"></i>
          </div>
          <h3>Local First</h3>
          <p>
            Everything runs in your browser. Your data can stay on your machine, persisted
            automatically.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">
            <i className="fa-solid fa-code-branch"></i>
          </div>
          <h3>Source Control Native</h3>
          <p>
            Your diagrams evolve beside the source and documentation they explain. Canonical JSON
            keeps every change inspectable in normal commits and pull requests.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">
            <i className="fa-solid fa-file-lines"></i>
          </div>
          <h3>Rich Documentation</h3>
          <p>
            Embed Mermaid diagrams, Markdown, and code snippets directly into your nodes. Coming
            soon - embed local and remote Typographs in your nodes.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">
            <i className="fa-solid fa-puzzle-piece"></i>
          </div>
          <h3>Shareable Type Systems</h3>
          <p>
            Validate and resolve data-only type packs and task profiles without executing package
            code. A capability-scoped plugin SDK is planned.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">
            <i className="fa-solid fa-palette"></i>
          </div>
          <h3>Themes</h3>
          <p>
            Customize the appearance with theme support. Choose from built-in themes or create your
            own.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">
            <i className="fa-solid fa-sliders"></i>
          </div>
          <h3>Customizable</h3>
          <p>
            Tailor the editor to your needs with extensive customization options and configurable
            settings.
          </p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">
            <i className="fa-solid fa-file-export"></i>
          </div>
          <h3>Portable</h3>
          <p>
            Keep diagrams as source-controlled JSON. Install an exact CLI runtime with{' '}
            <code>npm install --save-dev --save-exact @typograph/cli@0.1.0</code>, then run{' '}
            <code>npx typograph open my-diagram.typograph.json</code> or eject a standalone HTML
            file.
          </p>
        </div>
      </section>

      <footer className="tron-footer">
        <div className="footer-content">
          <p>Built with React Flow, Vite, Mermaid and ❤️.</p>
        </div>
      </footer>
    </div>
  )
}
