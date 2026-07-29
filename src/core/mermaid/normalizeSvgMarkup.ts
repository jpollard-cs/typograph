/**
 * Mermaid labels often emit HTML inside SVG `foreignObject` (e.g. `<p>…<br>…</p>`).
 * Browsers render that live, but `DOMParser` with `image/svg+xml` (and SVG-as-image
 * data URLs) require well-formed XML — non-self-closing void tags fail the parse.
 */

const HTML_VOID_ELEMENT_NAMES = [
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
] as const

const HTML_VOID_OPEN_TAG = new RegExp(`<(${HTML_VOID_ELEMENT_NAMES.join('|')})(\\s[^>]*)?>`, 'gi')

const HTML_VOID_CLOSE_TAG = new RegExp(`</(${HTML_VOID_ELEMENT_NAMES.join('|')})\\s*>`, 'gi')

/** Regex fallback for environments without a usable HTML DOMParser. */
export function normalizeHtmlVoidTagsWithRegex(svgMarkup: string): string {
  const withSelfClosingVoids = svgMarkup.replace(HTML_VOID_OPEN_TAG, (match, tagName, attrs) => {
    if (/\/>\s*$/.test(match)) return match
    const attributeText =
      typeof attrs === 'string' ? attrs.replace(/\s*\/\s*$/, '').replace(/\s+$/, '') : ''
    return `<${tagName}${attributeText}/>`
  })

  return withSelfClosingVoids.replace(HTML_VOID_CLOSE_TAG, '')
}

/**
 * Normalize Mermaid/HTML-in-SVG markup so it can be parsed as XML and loaded as an
 * SVG image. Prefer an HTML DOM round-trip (handles void tags and similar HTML
 * serialization quirks); fall back to void-tag regex replacement.
 */
export function normalizeSvgMarkupForXmlParse(svgMarkup: string): string {
  if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
    try {
      const htmlDocument = new DOMParser().parseFromString(
        `<!DOCTYPE html><html><body>${svgMarkup}</body></html>`,
        'text/html'
      )
      const svgRoot = htmlDocument.querySelector('svg')
      if (svgRoot) {
        if (!svgRoot.getAttribute('xmlns')) {
          svgRoot.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
        }
        return new XMLSerializer().serializeToString(svgRoot)
      }
    } catch {
      // Fall through to regex normalization.
    }
  }

  return normalizeHtmlVoidTagsWithRegex(svgMarkup)
}
