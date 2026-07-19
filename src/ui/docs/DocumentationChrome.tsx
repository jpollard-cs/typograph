import { Blocks, BookOpen, Github, Home } from 'lucide-react'

export type DocumentationArea = 'Docs' | 'Plugins'

export function DocumentationHeader({ area }: { readonly area: DocumentationArea }) {
  return (
    <header className="docs-header">
      <div className="docs-header-inner">
        <a className="docs-brand" href="../?landing=true" aria-label="Typograph home">
          <img className="docs-brand-mark" src="../favicon.svg" alt="" aria-hidden="true" />
          <span>Typograph</span>
          <strong>{area}</strong>
        </a>
        <div className="docs-header-actions">
          <a href="../?landing=true" title="Editor">
            <Home aria-hidden="true" size={17} />
            Editor
          </a>
          {area !== 'Docs' && (
            <a href="../docs/" title="Docs">
              <BookOpen aria-hidden="true" size={17} />
              Docs
            </a>
          )}
          {area !== 'Plugins' && (
            <a href="../plugins/" title="Plugins">
              <Blocks aria-hidden="true" size={17} />
              Plugins
            </a>
          )}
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
  )
}

export function DocumentationFooter() {
  return (
    <footer className="docs-footer">
      <span>Typograph documentation</span>
      <a href="https://github.com/jpollard-cs/typograph/blob/main/LICENSING.md">Licensing</a>
      <a href="https://github.com/jpollard-cs/typograph/blob/main/TRADEMARKS.md">Trademarks</a>
    </footer>
  )
}
