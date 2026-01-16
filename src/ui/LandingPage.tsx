import { useEffect, useRef } from 'react'

import { LandingBackground } from './LandingBackground'
import './landing.css'

type Props = {
  onLaunch: () => void
}

// Constants for parallax and perspective to match CSS
const TRON_PERSPECTIVE_PX = 800
const TRON_ROTATION_DEG = 75

export function LandingPage({ onLaunch }: Props) {
  const backgroundRef = useRef<HTMLElement | null>(null)
  const tronGridRef = useRef<HTMLElement | null>(null)
  const tronHorizonRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    // Cache DOM queries once
    backgroundRef.current = document.querySelector('.landing-background')
    tronGridRef.current = document.querySelector('.tron-grid')
    tronHorizonRef.current = document.querySelector('.tron-horizon')

    // Detect mobile devices - use viewport width as primary indicator
    // User agent check is a fallback for edge cases
    const isMobile =
      window.innerWidth < 768 ||
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)

    // Mobile parallax is 10% less intense, resulting in 0.72 (was too subtle at 0.64)
    const parallaxScale = isMobile ? 0.72 : 1.0

    const handleScroll = () => {
      const scrollY = window.scrollY
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight

      // Clamp scroll position to prevent over-translation
      const clampedScroll = Math.min(scrollY, maxScroll)

      if (backgroundRef.current) {
        // Parallax: background moves slower (40% of scroll speed, 28.8% on mobile)
        backgroundRef.current.style.transform = `translateY(${clampedScroll * 0.4 * parallaxScale}px)`
      }

      if (tronGridRef.current) {
        // Tron grid moves slightly faster to enhance depth (15% on desktop, 10.8% on mobile)
        tronGridRef.current.style.transform = `perspective(${TRON_PERSPECTIVE_PX}px) rotateX(${TRON_ROTATION_DEG}deg) translateY(${-clampedScroll * 0.15 * parallaxScale}px)`
      }

      if (tronHorizonRef.current) {
        // Horizon glow also moves slightly (10% on desktop, 7.2% on mobile)
        tronHorizonRef.current.style.transform = `translateY(${-clampedScroll * 0.1 * parallaxScale}px)`
      }
    }

    // Initial call to set up parallax after elements are available
    requestAnimationFrame(handleScroll)

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <div className="landing-page">
      <LandingBackground />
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
            <i className="fa-solid fa-users"></i>
          </div>
          <h3>Collaborative</h3>
          <p>
            Work together in real-time with built-in collaboration features powered by CRDT
            technology.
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
          <h3>Extensible Plugin Architecture</h3>
          <p>
            Create your own node types, export formats, etc.. Hook into various events and add
            custom behaviors and validation.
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
            Export to JSON with nodes, edges, and custom types. Run{' '}
            <code>npx typograph open my-diagram.json</code> to launch a local editor. Alternatively,
            eject into a standalone HTML file.
          </p>
        </div>
      </section>

      <footer className="tron-footer">
        <div className="tron-grid"></div>
        <div className="tron-horizon"></div>
        <div className="tron-scanline"></div>
        <div className="footer-content">
          <p>Built with React Flow, Vite, Mermaid and ❤️.</p>
        </div>
      </footer>
    </div>
  )
}
