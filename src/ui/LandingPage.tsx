import {
  ArrowRight,
  Blocks,
  BookOpen,
  Boxes,
  FileCode2,
  FileJson2,
  Github,
  HardDrive,
  Network,
  PackageOpen,
  SquareTerminal,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { LandingBackground } from './LandingBackground'
import { TronAudioControls } from './TronAudioControls'
import './landing.css'

type Props = {
  onLaunch: () => void
  easterEggsUnlocked: boolean
}

const capabilities = [
  {
    title: 'Local first',
    description: 'Edit in the browser and keep diagram data on your machine by default.',
    icon: HardDrive,
    accent: 'mint',
  },
  {
    title: 'Open and mergeable',
    description:
      'A portable JSON format that is already collaboration-native—keep files you control and merge them by meaning.',
    icon: Network,
    accent: 'sky',
  },
  {
    title: 'Rich visual docs',
    description: 'Combine connected nodes with Markdown, code, and rendered Mermaid diagrams.',
    icon: FileCode2,
    accent: 'rose',
  },
  {
    title: 'CLI when you need it',
    description: 'Validate files, pin an editor version for a project, or eject an offline viewer.',
    icon: SquareTerminal,
    accent: 'violet',
  },
  {
    title: 'Shareable type systems',
    description: 'Resolve data-only type packs and task profiles without executing package code.',
    icon: Boxes,
    accent: 'coral',
  },
  {
    title: 'Portable exports',
    description: 'Bundle definitions into JSON or eject a self-contained offline HTML viewer.',
    icon: PackageOpen,
    accent: 'mint',
  },
] as const

export function LandingPage({ onLaunch, easterEggsUnlocked }: Props) {
  const backgroundRef = useRef<HTMLElement | null>(null)
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null)

  useEffect(() => {
    backgroundRef.current = document.querySelector('.landing-background')

    const isMobile =
      window.innerWidth < 768 ||
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
    const parallaxScale = isMobile ? 0.72 : 1

    const handleScroll = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight
      const clampedScroll = Math.min(window.scrollY, maxScroll)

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

      {easterEggsUnlocked && (
        <TronAudioControls audioSrc="/tron_theme_audio.mp3" onFrequencyData={setFrequencyData} />
      )}

      <header className="landing-header">
        <a className="landing-brand" href="?landing=true" aria-label="Typograph home">
          <img className="landing-brand-mark" src="./favicon.svg" alt="" aria-hidden="true" />
          <span>Typograph</span>
        </a>
        <nav className="landing-header-actions" aria-label="Primary navigation">
          <a href="./docs/" className="landing-docs-link" title="Docs">
            <BookOpen aria-hidden="true" size={17} />
            <span>Docs</span>
          </a>
          <a href="./plugins/" className="landing-docs-link" title="Plugins">
            <Blocks aria-hidden="true" size={17} />
            <span>Plugins</span>
          </a>
          <a
            href="https://github.com/jpollard-cs/typograph"
            className="github-icon-link"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Typograph source on GitHub"
            title="GitHub"
          >
            <Github aria-hidden="true" size={20} />
          </a>
          <button className="landing-header-launch" onClick={onLaunch}>
            Open editor
            <ArrowRight aria-hidden="true" size={16} />
          </button>
        </nav>
      </header>

      <main>
        <section className="hero" aria-labelledby="landing-title">
          <div className="hero-copy">
            <p className="landing-eyebrow">
              <FileJson2 aria-hidden="true" size={16} />
              Open documents, collaborative by design
            </p>
            <h1 id="landing-title">Typograph</h1>
            <p className="hero-statement">
              An open, mergeable document format for complex systems—diagrams and docs in one file
              you control.
            </p>
            <p className="hero-summary">
              Diagrams and deep docs in one portable JSON file—local-first, no account, no paywalled
              project.
            </p>
            <div className="cta-group">
              <button className="btn-primary" onClick={onLaunch}>
                Launch editor
                <ArrowRight aria-hidden="true" size={18} />
              </button>
              <a href="./docs/" className="btn-secondary">
                <BookOpen aria-hidden="true" size={18} />
                Read the docs
              </a>
            </div>
            <dl className="hero-proof">
              <div>
                <dt>Format</dt>
                <dd>Portable JSON</dd>
              </div>
              <div>
                <dt>Account</dt>
                <dd>Not required</dd>
              </div>
              <div>
                <dt>Storage</dt>
                <dd>Yours by default</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="capabilities" aria-labelledby="capabilities-title">
          <div className="capabilities-inner">
            <div className="section-heading">
              <p className="section-kicker">One durable format</p>
              <h2 id="capabilities-title">Keep the diagram close to what it explains.</h2>
              <p>
                Typograph joins visual structure and deep documentation without turning either one
                into <em>your</em> data behind a paywall.
              </p>
            </div>
            <div className="capability-grid">
              {capabilities.map(({ title, description, icon: Icon, accent }) => (
                <article className="capability-item" key={title}>
                  <span className={`capability-icon capability-icon-${accent}`} aria-hidden="true">
                    <Icon size={21} />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="document-story" aria-labelledby="document-story-title">
          <div className="document-story-inner">
            <div className="document-story-copy">
              <p className="section-kicker">Detail without clutter</p>
              <h2 id="document-story-title">Map the system. Document the decisions.</h2>
              <p>
                Keep the canvas easy to scan, then open any node as a focused document with
                Markdown, code, decisions, links, and rendered Mermaid diagrams.
              </p>
            </div>
            <pre aria-label="Example rich node document">
              <code>{`# Checkout reliability

**Decision:** Retry idempotent payment requests at the boundary.

\`\`\`mermaid
flowchart LR
  Browser --> API --> Payments
  Payments --> Ledger
\`\`\``}</code>
            </pre>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <span>Typograph</span>
        <p>Built with React Flow, Vite, Mermaid, and Yjs.</p>
        <a href="https://github.com/jpollard-cs/typograph">Source</a>
      </footer>
    </div>
  )
}
