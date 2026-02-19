import mermaid from 'mermaid'
import {
  useState,
  useEffect,
  useRef,
  useId,
  memo,
  useCallback,
  useMemo,
  useLayoutEffect,
} from 'react'
import { createPortal } from 'react-dom'

import { buildMermaidErrorDiagnostic } from './utils/mermaidErrorDiagnostics'
import { getContrastRatio, resolveReadableTextColor } from '../core/themeUtils'

import type { TMermaidTheme } from '../core/graphSchema'
import type { MermaidErrorDiagnostic } from './utils/mermaidErrorDiagnostics'

type Props = {
  code: string
  className?: string
  onClick?: (e: React.MouseEvent) => void
  /** Mermaid theme to use for rendering */
  theme?: TMermaidTheme
  /** Custom theme variables for brand-aligned diagrams */
  themeVariables?: Record<string, string>
  /** Whether to enable Mermaid's dark mode logic */
  darkMode?: boolean
  /** Emits parsed Mermaid diagnostics for parent-level UX (line jump, highlighting, etc.) */
  onErrorChange?: (diagnostic: MermaidErrorDiagnostic | null) => void
  /** Show or hide the fullscreen popout entry point */
  allowFullscreen?: boolean
  /** Height behavior for the render viewport */
  fitMode?: 'adaptive' | 'fill'
}

type MermaidViewTransform = {
  scale: number
  x: number
  y: number
}

type MermaidSvgDimensions = {
  width: number
  height: number
  aspect: number
}

const DEFAULT_TRANSFORM: MermaidViewTransform = {
  scale: 1,
  x: 0,
  y: 0,
}
const MIN_ZOOM = 0.2
const MAX_ZOOM = 8
const ZOOM_STEP = 0.25
const VIEWPORT_HORIZONTAL_PADDING = 28
const MERMAID_FULLSCREEN_BODY_ATTR = 'data-mermaid-fullscreen-open'

let elkLayoutReady: boolean | null = null
let elkLayoutPromise: Promise<boolean> | null = null
let hasWarnedMissingElkLayout = false

// Test hook: reset module-level layout loader cache to keep unit tests isolated.
export function __resetMermaidLayoutCacheForTests() {
  elkLayoutReady = null
  elkLayoutPromise = null
  hasWarnedMissingElkLayout = false
}

function requestsElkLayout(source: string): boolean {
  return (
    /^\s*flowchart-elk\b/m.test(source) ||
    /\blayout\s*:\s*elk\b/i.test(source) ||
    /\bdefaultRenderer\s*:\s*elk\b/i.test(source)
  )
}

function fallbackElkLayoutToDagre(source: string): string {
  return source
    .replace(/^\s*flowchart-elk\b/gim, (value) => value.replace(/flowchart-elk/i, 'flowchart'))
    .replace(/\blayout\s*:\s*elk\b/gi, (value) => value.replace(/elk/i, 'dagre'))
    .replace(/\bdefaultRenderer\s*:\s*elk\b/gi, (value) => value.replace(/elk/i, 'dagre-wrapper'))
}

function appendThemeInitDirective(
  source: string,
  options: {
    theme: TMermaidTheme
    themeVariables?: Record<string, string>
    darkMode: boolean
    flowchartDefaultRenderer?: 'elk'
  }
): string {
  const init: Record<string, unknown> = {
    theme: options.theme,
    darkMode: options.darkMode,
  }
  if (options.themeVariables && Object.keys(options.themeVariables).length > 0) {
    init.themeVariables = options.themeVariables
  }
  if (options.flowchartDefaultRenderer) {
    init.flowchart = {
      defaultRenderer: options.flowchartDefaultRenderer,
    }
  }
  const directive = `%%{init: ${JSON.stringify(init)}}%%`
  return `${source.trimEnd()}\n${directive}`
}

async function ensureElkLayoutSupport(): Promise<boolean> {
  if (elkLayoutReady !== null) return elkLayoutReady
  if (elkLayoutPromise) return elkLayoutPromise

  elkLayoutPromise = (async () => {
    try {
      const module = await import('@mermaid-js/layout-elk')
      const candidate = module as
        | {
            default?: unknown
            layoutLoaders?: unknown
            loaders?: unknown
          }
        | undefined

      const loaders =
        (Array.isArray(candidate?.default) ? candidate.default : null) ||
        (Array.isArray(candidate?.layoutLoaders) ? candidate.layoutLoaders : null) ||
        (Array.isArray(candidate?.loaders) ? candidate.loaders : null) ||
        (Array.isArray(module) ? module : null)

      if (!loaders || !loaders.length) {
        elkLayoutReady = false
        return false
      }

      mermaid.registerLayoutLoaders(loaders as never)
      elkLayoutReady = true
      return true
    } catch {
      elkLayoutReady = false
      return false
    } finally {
      elkLayoutPromise = null
    }
  })()

  return elkLayoutPromise
}

function parseSvgDimension(value: string | undefined): number | null {
  if (!value) return null
  if (value.includes('%')) return null
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  return parsed
}

function extractSvgDimensions(svgMarkup: string): MermaidSvgDimensions | null {
  const viewBoxMatch = svgMarkup.match(/\bviewBox=["']([^"']+)["']/i)
  if (viewBoxMatch) {
    const values = viewBoxMatch[1].trim().split(/[\s,]+/)
    if (values.length === 4) {
      const width = Number.parseFloat(values[2])
      const height = Number.parseFloat(values[3])
      if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
        return { width, height, aspect: width / height }
      }
    }
  }

  const widthMatch = svgMarkup.match(/\bwidth=["']([^"']+)["']/i)
  const heightMatch = svgMarkup.match(/\bheight=["']([^"']+)["']/i)
  const width = parseSvgDimension(widthMatch?.[1])
  const height = parseSvgDimension(heightMatch?.[1])
  if (width && height) {
    return { width, height, aspect: width / height }
  }

  return null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function getInlineStyleValue(styleValue: string | null, key: string): string | null {
  if (!styleValue) return null
  const keyLower = key.toLowerCase()
  const declarations = styleValue.split(';')
  for (const declaration of declarations) {
    const [rawProperty, ...rawValueParts] = declaration.split(':')
    if (!rawProperty || rawValueParts.length === 0) continue
    const property = rawProperty.trim().toLowerCase()
    if (property !== keyLower) continue
    const value = rawValueParts.join(':').trim()
    if (!value) continue
    return value
  }
  return null
}

function upsertInlineStyle(styleValue: string | null, key: string, value: string): string {
  const keyLower = key.toLowerCase()
  const declarations = (styleValue || '')
    .split(';')
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .filter((declaration) => {
      const [rawProperty] = declaration.split(':')
      if (!rawProperty) return false
      return rawProperty.trim().toLowerCase() !== keyLower
    })
  declarations.push(`${key}: ${value}`)
  return declarations.join('; ')
}

function isRenderableColor(value: string | null): value is string {
  if (!value) return false
  const normalized = value.trim().toLowerCase()
  if (!normalized) return false
  if (normalized === 'none' || normalized === 'transparent') return false
  if (normalized.startsWith('url(')) return false
  return true
}

function getElementFillColor(element: Element): string | null {
  const fillAttr = element.getAttribute('fill')
  if (isRenderableColor(fillAttr)) return fillAttr.trim()

  const styleFill = getInlineStyleValue(element.getAttribute('style'), 'fill')
  if (isRenderableColor(styleFill)) return styleFill.trim()

  return null
}

function getElementStrokeColor(element: Element): string | null {
  const strokeAttr = element.getAttribute('stroke')
  if (isRenderableColor(strokeAttr)) return strokeAttr.trim()

  const styleStroke = getInlineStyleValue(element.getAttribute('style'), 'stroke')
  if (isRenderableColor(styleStroke)) return styleStroke.trim()

  return null
}

function getElementTextColor(element: Element): string | null {
  const fillAttr = element.getAttribute('fill')
  if (isRenderableColor(fillAttr)) return fillAttr.trim()

  const styleFill = getInlineStyleValue(element.getAttribute('style'), 'fill')
  if (isRenderableColor(styleFill)) return styleFill.trim()

  const styleColor = getInlineStyleValue(element.getAttribute('style'), 'color')
  if (isRenderableColor(styleColor)) return styleColor.trim()

  return null
}

function extractPatternId(value: string | null): string | null {
  if (!value) return null
  const normalized = value.trim().replace(/\s+/g, '')
  const match = normalized.match(/^url\((['"]?)#([^'")]+)\1\)$/i)
  return match ? match[2] : null
}

function resolvePatternSolidFill(svgDoc: Document, patternId: string): string | null {
  const pattern = svgDoc.getElementById(patternId)
  if (!pattern) return null

  // Prefer geometric fills first: rough/handDrawn patterns often include
  // stroked path scribbles that are not the actual background tone.
  const preferredCandidates = pattern.querySelectorAll('rect, ellipse, circle, polygon')
  for (const candidate of preferredCandidates) {
    const fill = getElementFillColor(candidate)
    if (fill) return fill
  }

  const fallbackCandidates = pattern.querySelectorAll('path')
  for (const candidate of fallbackCandidates) {
    const fill = getElementFillColor(candidate)
    if (fill) return fill
  }

  return null
}

function resolveShapeFillColor(
  shape: Element,
  svgDoc: Document,
  options?: { allowPatternFill?: boolean }
): string | null {
  const fillAttr = shape.getAttribute('fill')
  const fillStyle = getInlineStyleValue(shape.getAttribute('style'), 'fill')
  const directFill = getElementFillColor(shape)
  if (directFill) return directFill

  if (!options?.allowPatternFill) return null

  const patternId = extractPatternId(fillAttr) || extractPatternId(fillStyle)
  if (!patternId) return null
  return resolvePatternSolidFill(svgDoc, patternId)
}

function getGroupPreferredTextColor(group: Element): string | null {
  const svgTextNode = group.querySelector('text, tspan')
  if (svgTextNode) {
    const color = getElementTextColor(svgTextNode)
    if (color) return color
  }

  const htmlLabelNode = group.querySelector(
    '.nodeLabel, .edgeLabel, .cluster-label, foreignObject span, foreignObject div, foreignObject p'
  )
  if (htmlLabelNode) {
    const color = getElementTextColor(htmlLabelNode)
    if (color) return color
  }

  return null
}

function applyGroupTextColor(
  group: Element,
  color: string,
  options?: { important?: boolean }
): void {
  const styleColor = options?.important ? `${color} !important` : color
  const svgTextNodes = group.querySelectorAll('text, tspan')
  svgTextNodes.forEach((node) => {
    node.setAttribute('fill', color)
    node.setAttribute('style', upsertInlineStyle(node.getAttribute('style'), 'fill', styleColor))
  })

  const htmlLabelNodes = group.querySelectorAll(
    '.nodeLabel, .edgeLabel, .cluster-label, foreignObject span, foreignObject div, foreignObject p'
  )
  htmlLabelNodes.forEach((node) => {
    node.setAttribute('style', upsertInlineStyle(node.getAttribute('style'), 'color', styleColor))
  })
}

function ensureStrokeWidth(styleValue: string | null, minWidth: number): string {
  const rawStrokeWidth = getInlineStyleValue(styleValue, 'stroke-width')
  const parsed = rawStrokeWidth ? Number.parseFloat(rawStrokeWidth) : Number.NaN
  const nextWidth = Number.isFinite(parsed) ? Math.max(parsed, minWidth) : minWidth
  return upsertInlineStyle(styleValue, 'stroke-width', String(nextWidth))
}

function parseSvgLength(element: Element, attributeName: string): number | null {
  const raw = element.getAttribute(attributeName)
  if (!raw) return null
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) ? Math.max(0, value) : null
}

function getShapeAreaScore(shape: Element): number {
  const tag = shape.tagName.toLowerCase()
  if (tag === 'rect') {
    const width = parseSvgLength(shape, 'width')
    const height = parseSvgLength(shape, 'height')
    if (width !== null && height !== null) return width * height
  }
  if (tag === 'ellipse') {
    const rx = parseSvgLength(shape, 'rx')
    const ry = parseSvgLength(shape, 'ry')
    if (rx !== null && ry !== null) return Math.PI * rx * ry
  }
  if (tag === 'circle') {
    const radius = parseSvgLength(shape, 'r')
    if (radius !== null) return Math.PI * radius * radius
  }
  if (tag === 'polygon' || tag === 'path') {
    const graphic = shape as unknown as SVGGraphicsElement
    if (typeof graphic.getBBox === 'function') {
      try {
        const box = graphic.getBBox()
        if (box.width > 0 && box.height > 0) return box.width * box.height
      } catch {
        // Ignore detached/unsupported bbox lookups.
      }
    }
  }
  // Keep deterministic fallback ordering when dimensions are unavailable.
  return tag === 'path' ? 1 : 0.5
}

function getGroupBackgroundColor(group: Element, svgDoc: Document): string | null {
  const classList = group.getAttribute('class') || ''
  const allowPatternFill =
    classList.includes('node') || classList.includes('rough-node') || classList.includes('cluster')
  const shapeElements = group.querySelectorAll('rect, polygon, path, ellipse, circle')
  let bestColor: string | null = null
  let bestArea = -1
  for (const shape of shapeElements) {
    const color = resolveShapeFillColor(shape, svgDoc, { allowPatternFill })
    if (!color) continue
    const area = getShapeAreaScore(shape)
    if (area > bestArea) {
      bestArea = area
      bestColor = color
    }
  }
  return bestColor
}

function resolveBalancedStrokeColor(options: {
  preferred: string
  darkSurface: string
  darkMode: boolean
  lightSurface?: string
}): string {
  const lightSurface = options.lightSurface || '#f8fafc'
  const candidateSet = new Set<string>([
    options.preferred,
    '#6b7280',
    '#64748b',
    '#475569',
    '#94a3b8',
    '#334155',
    '#111827',
    '#f8fafc',
  ])
  if (!options.darkMode) {
    candidateSet.add('#334155')
    candidateSet.add('#1f2937')
  }

  const candidates = Array.from(candidateSet).filter((candidate) => candidate.trim().length > 0)
  let bestCandidate = options.preferred
  let bestScore = -1

  for (const candidate of candidates) {
    const ratioOnDarkSurface = getContrastRatio(candidate, options.darkSurface, options.darkSurface)
    const ratioOnLightSurface = getContrastRatio(candidate, lightSurface, lightSurface)
    if (ratioOnDarkSurface >= 3 && ratioOnLightSurface >= 3) {
      return candidate
    }
    const score = Math.min(ratioOnDarkSurface, ratioOnLightSurface)
    if (score > bestScore) {
      bestScore = score
      bestCandidate = candidate
    }
  }

  return bestCandidate
}

function resolveClusterFillOpacity(
  fillColor: string | null,
  options: { darkMode: boolean; backdropColor: string }
): string {
  if (!options.darkMode || !fillColor) return '1'
  const contrast = getContrastRatio(fillColor, options.backdropColor, options.backdropColor)
  if (contrast >= 9) return '0.14'
  if (contrast >= 6) return '0.2'
  if (contrast >= 4.5) return '0.28'
  if (contrast >= 3) return '0.38'
  return '0.52'
}

function applyEdgeLabelContrast(
  svgDoc: Document,
  options: { darkMode: boolean; backdropColor: string }
): void {
  const edgeLabelGroups = svgDoc.querySelectorAll('g.edgeLabel')
  if (!edgeLabelGroups.length) return

  const labelBackground = options.darkMode ? '#111827' : '#f8fafc'
  const labelBorder = options.darkMode ? '#64748b' : '#cbd5e1'

  edgeLabelGroups.forEach((group) => {
    const labelShapes = group.querySelectorAll('rect, polygon, path')
    labelShapes.forEach((shape) => {
      let style = shape.getAttribute('style')
      style = upsertInlineStyle(style, 'fill', `${labelBackground} !important`)
      style = upsertInlineStyle(style, 'stroke', `${labelBorder} !important`)
      style = upsertInlineStyle(style, 'fill-opacity', options.darkMode ? '0.96' : '1')
      style = ensureStrokeWidth(style, 1)
      shape.setAttribute('fill', labelBackground)
      shape.setAttribute('stroke', labelBorder)
      shape.setAttribute('style', style)
    })

    const labelText = resolveReadableTextColor({
      background: labelBackground,
      preferred: getGroupPreferredTextColor(group) || (options.darkMode ? '#e2e8f0' : '#111827'),
      fallbacks: options.darkMode
        ? ['#f8fafc', '#e2e8f0', '#cbd5e1', '#111827']
        : ['#111827', '#334155', '#1f2937'],
      darkText: '#111827',
      lightText: '#f8fafc',
      minRatio: 4.5,
      backdrop: options.backdropColor,
    })

    applyGroupTextColor(group, labelText, { important: true })

    const htmlLabelNodes = group.querySelectorAll(
      'foreignObject div, foreignObject span, .edgeLabel, .label'
    )
    htmlLabelNodes.forEach((node) => {
      let style = node.getAttribute('style')
      style = upsertInlineStyle(style, 'background-color', `${labelBackground} !important`)
      style = upsertInlineStyle(style, 'border-color', `${labelBorder} !important`)
      style = upsertInlineStyle(style, 'color', `${labelText} !important`)
      if (options.darkMode) {
        style = upsertInlineStyle(style, 'opacity', '0.98')
      }
      node.setAttribute('style', style)
    })
  })
}

function stripLeadingMermaidFrontmatter(source: string): string {
  if (!source.startsWith('---')) return source
  const closingMatch = source.match(/^---\s*\n[\s\S]*?\n---\s*\n?/)
  if (!closingMatch) return source
  return source.slice(closingMatch[0].length).trimStart()
}

function isFlowchartDiagram(source: string): boolean {
  const declarationSource = stripLeadingMermaidFrontmatter(source)
  return /^\s*(graph|flowchart|flowchart-elk)\b/m.test(declarationSource)
}

function hasExplicitFlowchartLayoutConfig(source: string): boolean {
  return (
    /^\s*flowchart-elk\b/m.test(source) ||
    /^\s*layout\s*:/im.test(source) ||
    /\bdefaultRenderer\s*:/i.test(source)
  )
}

function hasMermaidDiagramDeclaration(source: string): boolean {
  const declarationSource = stripLeadingMermaidFrontmatter(source)
  return /^\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|quadrantChart|requirementDiagram|c4Context)\b/m.test(
    declarationSource
  )
}

function applyMermaidContrastAdjustments(
  svgMarkup: string,
  options: { darkMode: boolean; backdropColor: string }
): string {
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    return svgMarkup
  }

  try {
    const parser = new DOMParser()
    const svgDoc = parser.parseFromString(svgMarkup, 'image/svg+xml')
    if (svgDoc.querySelector('parsererror')) return svgMarkup

    const svgRoot = svgDoc.documentElement
    if (!svgRoot || svgRoot.tagName.toLowerCase() !== 'svg') return svgMarkup

    // Mermaid injects a pixel max-width inline style that can undersize simple diagrams.
    // Normalize to container-driven sizing so locked mode fills available preview space.
    let rootStyle = svgRoot.getAttribute('style')
    rootStyle = upsertInlineStyle(rootStyle, 'max-width', '100%')
    rootStyle = upsertInlineStyle(rootStyle, 'width', '100%')
    rootStyle = upsertInlineStyle(rootStyle, 'height', '100%')
    if (options.darkMode) {
      // Mermaid often emits a light SVG canvas background that clashes with dark themes.
      // Force a transparent canvas so only diagram primitives remain visible.
      rootStyle = upsertInlineStyle(rootStyle, 'background-color', 'transparent')
      rootStyle = upsertInlineStyle(rootStyle, 'background', 'transparent')
    }
    svgRoot.setAttribute('style', rootStyle)
    svgRoot.setAttribute('width', '100%')
    svgRoot.setAttribute('height', '100%')
    if (!svgRoot.getAttribute('preserveAspectRatio')) {
      svgRoot.setAttribute('preserveAspectRatio', 'xMidYMid meet')
    }

    const diagramGroups = svgDoc.querySelectorAll(
      'g.node, g.rough-node, g.cluster, g.edgeLabel, g.cluster-label'
    )
    const groupOwnedTextNodes = new Set<Element>()
    diagramGroups.forEach((group) => {
      group.querySelectorAll('text, tspan').forEach((node) => groupOwnedTextNodes.add(node))
    })
    diagramGroups.forEach((group) => {
      const fillColor = getGroupBackgroundColor(group, svgDoc)
      const classList = group.getAttribute('class') || ''
      const background = fillColor || (classList.includes('edgeLabel') ? '#f8fafc' : null)
      if (!background) return

      const readableText = resolveReadableTextColor({
        background,
        preferred: getGroupPreferredTextColor(group) || (options.darkMode ? '#e2e8f0' : '#111827'),
        fallbacks: options.darkMode
          ? ['#f8fafc', '#e2e8f0', '#cbd5e1', '#111827']
          : ['#111827', '#334155', '#f8fafc'],
        darkText: '#111827',
        lightText: '#f8fafc',
        minRatio: 4.5,
        backdrop: options.backdropColor,
      })

      applyGroupTextColor(group, readableText)
    })

    const freeTextNodes = svgDoc.querySelectorAll('text, tspan')
    freeTextNodes.forEach((textNode) => {
      if (groupOwnedTextNodes.has(textNode)) return
      const currentFill =
        getElementTextColor(textNode) || (options.darkMode ? '#e2e8f0' : '#111827')
      const ratio = getContrastRatio(currentFill, options.backdropColor, options.backdropColor)
      if (ratio >= 4.5) return
      const readable = resolveReadableTextColor({
        background: options.backdropColor,
        preferred: currentFill,
        fallbacks: options.darkMode ? ['#f8fafc', '#e2e8f0', '#cbd5e1'] : ['#111827', '#334155'],
        darkText: '#111827',
        lightText: '#f8fafc',
        minRatio: 4.5,
        backdrop: options.backdropColor,
      })
      textNode.setAttribute('fill', readable)
      textNode.setAttribute(
        'style',
        upsertInlineStyle(textNode.getAttribute('style'), 'fill', readable)
      )
    })

    const edgePaths = svgDoc.querySelectorAll(
      '.edgePath path, .flowchart-link, .messageLine0, .messageLine1, .relation'
    )
    edgePaths.forEach((edgePath) => {
      const currentStroke =
        getElementStrokeColor(edgePath) || (options.darkMode ? '#cbd5e1' : '#334155')
      const readableStroke = resolveBalancedStrokeColor({
        preferred: currentStroke,
        darkSurface: options.backdropColor,
        darkMode: options.darkMode,
      })

      edgePath.setAttribute('stroke', readableStroke)
      let style = upsertInlineStyle(edgePath.getAttribute('style'), 'stroke', readableStroke)
      style = ensureStrokeWidth(style, options.darkMode ? 1.4 : 1.1)
      style = upsertInlineStyle(style, 'stroke-opacity', options.darkMode ? '0.95' : '1')
      edgePath.setAttribute('style', style)
    })

    const edgeMarkers = svgDoc.querySelectorAll('marker path, marker polygon')
    edgeMarkers.forEach((markerNode) => {
      const currentFill =
        getElementFillColor(markerNode) || getElementStrokeColor(markerNode) || '#94a3b8'
      const readableFill = resolveBalancedStrokeColor({
        preferred: currentFill,
        darkSurface: options.backdropColor,
        darkMode: options.darkMode,
      })
      markerNode.setAttribute('fill', readableFill)
      markerNode.setAttribute('stroke', readableFill)
      let markerStyle = upsertInlineStyle(markerNode.getAttribute('style'), 'fill', readableFill)
      markerStyle = upsertInlineStyle(markerStyle, 'stroke', readableFill)
      markerStyle = upsertInlineStyle(
        markerStyle,
        'stroke-opacity',
        options.darkMode ? '0.95' : '1'
      )
      markerNode.setAttribute('style', markerStyle)
    })

    applyEdgeLabelContrast(svgDoc, options)

    if (options.darkMode) {
      const clusterShapes = svgDoc.querySelectorAll(
        'g.cluster rect, g.cluster polygon, g.cluster path, rect.cluster, polygon.cluster, path.cluster'
      )
      clusterShapes.forEach((clusterShape) => {
        let style = clusterShape.getAttribute('style')
        const fillColor = resolveShapeFillColor(clusterShape, svgDoc, { allowPatternFill: true })
        const fillContrast = fillColor
          ? getContrastRatio(fillColor, options.backdropColor, options.backdropColor)
          : 0
        if (fillContrast >= 5.5) {
          // Keep dark theme clusters visually integrated with dark canvas,
          // even when Mermaid emits very light defaults or authored light fills.
          style = upsertInlineStyle(style, 'fill', `${options.backdropColor} !important`)
          style = upsertInlineStyle(style, 'fill-opacity', '0.82 !important')
          clusterShape.setAttribute('fill', options.backdropColor)
        } else {
          style = upsertInlineStyle(
            style,
            'fill-opacity',
            resolveClusterFillOpacity(fillColor, {
              darkMode: options.darkMode,
              backdropColor: options.backdropColor,
            })
          )
        }
        const currentStroke =
          getElementStrokeColor(clusterShape) || getElementFillColor(clusterShape) || '#94a3b8'
        const readableStroke = resolveReadableTextColor({
          background: options.backdropColor,
          preferred: currentStroke,
          fallbacks: ['#e2e8f0', '#cbd5e1', '#94a3b8'],
          darkText: '#111827',
          lightText: '#f8fafc',
          minRatio: 3.5,
          backdrop: options.backdropColor,
        })
        style = upsertInlineStyle(style, 'stroke', readableStroke)
        style = ensureStrokeWidth(style, 1.2)
        clusterShape.setAttribute('stroke', readableStroke)
        clusterShape.setAttribute('style', style)
      })
    }

    return new XMLSerializer().serializeToString(svgRoot)
  } catch {
    return svgMarkup
  }
}

function computeAdaptiveViewportHeight(
  dimensions: MermaidSvgDimensions,
  viewportWidth: number
): number {
  const safeWidth = Math.max(220, viewportWidth - VIEWPORT_HORIZONTAL_PADDING)
  const renderedHeight = safeWidth / Math.max(dimensions.aspect, 0.01)
  const isUltraWide = dimensions.aspect >= 4
  const isVeryWide = dimensions.aspect >= 2.4

  const minHeight = isUltraWide ? 170 : isVeryWide ? 210 : 250
  const maxHeight = isUltraWide ? 360 : isVeryWide ? 460 : 640
  const padding = isUltraWide ? 20 : isVeryWide ? 30 : 42

  return Math.round(clamp(renderedHeight + padding, minHeight, maxHeight))
}

// Track the last initialized theme to avoid redundant re-initialization
let lastInitializedTheme: string | null = null
let lastInitializedVariables: string | null = null
let lastInitializedDarkMode: boolean | null = null

/**
 * MermaidDiagram component renders Mermaid diagrams with theme support
 * Supports all Mermaid diagram types and provides error handling
 *
 * NOTE: This component is memoized to prevent unnecessary re-renders that cause flickering
 */
export const MermaidDiagram = memo(function MermaidDiagram({
  code,
  className,
  onClick,
  theme = 'default',
  themeVariables,
  darkMode = false,
  onErrorChange,
  allowFullscreen = true,
  fitMode = 'adaptive',
}: Props) {
  const [svg, setSvg] = useState('')
  const [diagnostic, setDiagnostic] = useState<MermaidErrorDiagnostic | null>(null)
  const [svgDimensions, setSvgDimensions] = useState<MermaidSvgDimensions | null>(null)
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)
  const [viewTransform, setViewTransform] = useState<MermaidViewTransform>(DEFAULT_TRANSFORM)
  const [isZoomUnlocked, setIsZoomUnlocked] = useState(false)
  const [zoomDraft, setZoomDraft] = useState('100')
  const [isEditingZoom, setIsEditingZoom] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const [fullscreenSnapshot, setFullscreenSnapshot] = useState<{
    code: string
    theme: TMermaidTheme
    themeVariables?: Record<string, string>
    darkMode: boolean
  } | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const zoomInputRef = useRef<HTMLInputElement | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    clientX: number
    clientY: number
    moved: boolean
  } | null>(null)
  // Use React's useId for stable, unique IDs across renders
  const reactId = useId()
  const renderCountRef = useRef(0)
  // Track if this specific instance has rendered to avoid re-render flicker
  const hasRenderedRef = useRef(false)

  // Re-initialize mermaid when theme or themeVariables change
  // Only re-initialize if the theme actually changed (not just reference)
  const themeVariablesKey = themeVariables ? JSON.stringify(themeVariables) : ''
  const backdropColor = useMemo(
    () =>
      (themeVariables && typeof themeVariables.background === 'string'
        ? themeVariables.background
        : undefined) || (darkMode ? '#0f172a' : '#ffffff'),
    [darkMode, themeVariables]
  )

  useEffect(() => {
    // Skip if already initialized with same values
    if (
      lastInitializedTheme === theme &&
      lastInitializedVariables === themeVariablesKey &&
      lastInitializedDarkMode === darkMode
    ) {
      return
    }

    lastInitializedTheme = theme
    lastInitializedVariables = themeVariablesKey
    lastInitializedDarkMode = darkMode

    mermaid.initialize({
      startOnLoad: false,
      suppressErrorRendering: true,
      securityLevel: 'strict',
      theme,
      themeVariables: themeVariables || {},
      darkMode,
    })
  }, [theme, themeVariables, darkMode, themeVariablesKey])

  // Track the last rendered code to avoid re-rendering the same diagram
  const lastRenderedCodeRef = useRef<string>('')
  const lastRenderedThemeRef = useRef<string>('')
  const lastRenderedVariablesRef = useRef<string>('')
  const lastRenderedDarkModeRef = useRef<boolean | null>(null)

  const clampScale = useCallback((value: number) => {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value))
  }, [])

  const adjustScale = useCallback(
    (
      delta: number,
      anchor?: {
        clientX: number
        clientY: number
        viewport: HTMLDivElement
      }
    ) => {
      setViewTransform((previous) => {
        const nextScale = clampScale(previous.scale + delta)
        if (nextScale === previous.scale) return previous
        const shouldRecenter = nextScale <= DEFAULT_TRANSFORM.scale + 0.001

        if (!anchor) {
          if (shouldRecenter) {
            return {
              ...DEFAULT_TRANSFORM,
              scale: nextScale,
            }
          }
          return {
            ...previous,
            scale: nextScale,
          }
        }

        const rect = anchor.viewport.getBoundingClientRect()
        const centerX = rect.width / 2
        const centerY = rect.height / 2
        const pointerX = anchor.clientX - rect.left
        const pointerY = anchor.clientY - rect.top
        const worldX = (pointerX - centerX - previous.x) / previous.scale
        const worldY = (pointerY - centerY - previous.y) / previous.scale

        const nextTransform = {
          scale: nextScale,
          x: pointerX - centerX - worldX * nextScale,
          y: pointerY - centerY - worldY * nextScale,
        }

        if (shouldRecenter) {
          return {
            ...nextTransform,
            x: DEFAULT_TRANSFORM.x,
            y: DEFAULT_TRANSFORM.y,
          }
        }

        return nextTransform
      })
    },
    [clampScale]
  )

  const resetView = useCallback(() => {
    setViewTransform(DEFAULT_TRANSFORM)
  }, [])

  useLayoutEffect(() => {
    setIsZoomUnlocked(false)
    setIsEditingZoom(false)
    resetView()
  }, [code, darkMode, resetView, theme, themeVariablesKey])

  useEffect(() => {
    if (!isEditingZoom) {
      setZoomDraft(String(Math.round(viewTransform.scale * 100)))
    }
  }, [isEditingZoom, viewTransform.scale])

  const isFullscreenOpen = Boolean(fullscreenSnapshot)
  const hasFullscreenSnapshotDrift =
    Boolean(fullscreenSnapshot) &&
    (fullscreenSnapshot?.code !== code ||
      fullscreenSnapshot?.theme !== theme ||
      fullscreenSnapshot?.darkMode !== darkMode ||
      JSON.stringify(fullscreenSnapshot?.themeVariables || {}) !== themeVariablesKey)

  const openFullscreen = useCallback(() => {
    setFullscreenSnapshot({
      code,
      theme,
      themeVariables: themeVariables ? { ...themeVariables } : undefined,
      darkMode,
    })
  }, [code, darkMode, theme, themeVariables])

  const refreshFullscreenSnapshot = useCallback(() => {
    setFullscreenSnapshot((previous) => {
      if (!previous) return previous
      return {
        code,
        theme,
        themeVariables: themeVariables ? { ...themeVariables } : undefined,
        darkMode,
      }
    })
  }, [code, darkMode, theme, themeVariables])

  const closeFullscreen = useCallback(() => {
    setFullscreenSnapshot(null)
  }, [])

  useEffect(() => {
    if (!isFullscreenOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeFullscreen()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeFullscreen, isFullscreenOpen])

  useEffect(() => {
    if (!isFullscreenOpen || typeof document === 'undefined') return
    const body = document.body
    const previousOverflow = body.style.overflow
    body.style.overflow = 'hidden'
    body.setAttribute(MERMAID_FULLSCREEN_BODY_ATTR, 'true')
    return () => {
      body.style.overflow = previousOverflow
      body.removeAttribute(MERMAID_FULLSCREEN_BODY_ATTR)
    }
  }, [isFullscreenOpen])

  const recalculateViewportHeight = useCallback(() => {
    if (fitMode === 'fill') {
      setViewportHeight(null)
      return
    }
    if (!svgDimensions) {
      setViewportHeight(null)
      return
    }
    const viewportWidth = viewportRef.current?.clientWidth ?? svgDimensions.width
    const nextHeight = computeAdaptiveViewportHeight(svgDimensions, viewportWidth)
    setViewportHeight((previous) => (previous === nextHeight ? previous : nextHeight))
  }, [fitMode, svgDimensions])

  useEffect(() => {
    recalculateViewportHeight()
  }, [recalculateViewportHeight])

  useEffect(() => {
    if (!svgDimensions || !viewportRef.current || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(() => {
      recalculateViewportHeight()
    })
    observer.observe(viewportRef.current)
    return () => observer.disconnect()
  }, [recalculateViewportHeight, svgDimensions])

  useEffect(() => {
    if (!isEditingZoom) return

    const frame = requestAnimationFrame(() => {
      zoomInputRef.current?.focus()
      zoomInputRef.current?.select()
    })

    return () => cancelAnimationFrame(frame)
  }, [isEditingZoom])

  const commitZoomDraft = useCallback(
    (rawValue?: string) => {
      setIsEditingZoom(false)
      if (!isZoomUnlocked) {
        setZoomDraft(String(Math.round(viewTransform.scale * 100)))
        return
      }
      const valueToCommit = rawValue ?? zoomDraft
      const parsed = Number.parseFloat(valueToCommit)
      if (!Number.isFinite(parsed)) {
        setZoomDraft(String(Math.round(viewTransform.scale * 100)))
        return
      }

      const clampedScale = clampScale(parsed / 100)
      setViewTransform((previous) => ({
        ...previous,
        scale: clampedScale,
        ...(clampedScale <= DEFAULT_TRANSFORM.scale + 0.001
          ? { x: DEFAULT_TRANSFORM.x, y: DEFAULT_TRANSFORM.y }
          : {}),
      }))
    },
    [clampScale, isZoomUnlocked, viewTransform.scale, zoomDraft]
  )

  const cancelZoomEdit = useCallback(() => {
    setIsEditingZoom(false)
    setZoomDraft(String(Math.round(viewTransform.scale * 100)))
  }, [viewTransform.scale])

  useEffect(() => {
    return () => {
      onErrorChange?.(null)
    }
  }, [onErrorChange])

  useEffect(() => {
    let cancelled = false

    const render = async () => {
      if (!code.trim()) {
        setSvg('')
        setSvgDimensions(null)
        setViewportHeight(null)
        setDiagnostic(null)
        onErrorChange?.(null)
        lastRenderedCodeRef.current = ''
        resetView()
        return
      }

      let processedCode = code.trim()

      // Basic cleanup: remove leading 'mermaid' keyword if present (common mistake in markdown blocks)
      if (processedCode.startsWith('mermaid')) {
        processedCode = processedCode.substring(7).trim()
      }

      // Auto-detect graph TD if not specified
      // Using multiline regex matching to ignore leading comments/whitespace issues
      if (!hasMermaidDiagramDeclaration(processedCode)) {
        if (processedCode.includes('-->') || processedCode.includes('---')) {
          processedCode = 'graph TD\n' + processedCode
        }
      }

      let renderCode = processedCode
      const explicitElkRequest = requestsElkLayout(renderCode)
      const shouldDefaultFlowchartToElk =
        isFlowchartDiagram(renderCode) && !hasExplicitFlowchartLayoutConfig(renderCode)
      const needsElkSupport = explicitElkRequest || shouldDefaultFlowchartToElk

      let hasElkLayout = false
      if (needsElkSupport) {
        hasElkLayout = await ensureElkLayoutSupport()
      }

      if (explicitElkRequest && !hasElkLayout) {
        if (!hasWarnedMissingElkLayout) {
          hasWarnedMissingElkLayout = true
          console.warn(
            '[MermaidDiagram] `layout: elk` requested but `@mermaid-js/layout-elk` is not installed. Falling back to dagre.'
          )
        }
        renderCode = fallbackElkLayoutToDagre(renderCode)
      }

      renderCode = appendThemeInitDirective(renderCode, {
        theme,
        themeVariables,
        darkMode,
        flowchartDefaultRenderer: shouldDefaultFlowchartToElk && hasElkLayout ? 'elk' : undefined,
      })

      // Skip re-rendering if NO inputs have changed (code, theme, or variables)
      const variablesJson = themeVariablesKey
      if (
        processedCode === lastRenderedCodeRef.current &&
        theme === lastRenderedThemeRef.current &&
        variablesJson === lastRenderedVariablesRef.current &&
        darkMode === lastRenderedDarkModeRef.current &&
        svg &&
        !diagnostic
      ) {
        return
      }

      // Generate a truly unique ID using React's useId + render count + timestamp
      renderCountRef.current += 1
      const uniqueId = `mermaid-${reactId.replace(/:/g, '')}-${renderCountRef.current}-${Date.now()}`

      try {
        // Parse first to catch syntax errors before attempting render
        await mermaid.parse(renderCode)

        if (cancelled) return

        const { svg: renderedSvg } = await mermaid.render(uniqueId, renderCode)

        if (cancelled) return

        const contrastAdjustedSvg = applyMermaidContrastAdjustments(renderedSvg, {
          darkMode,
          backdropColor,
        })

        const shouldResetView =
          processedCode !== lastRenderedCodeRef.current ||
          theme !== lastRenderedThemeRef.current ||
          themeVariablesKey !== lastRenderedVariablesRef.current ||
          darkMode !== lastRenderedDarkModeRef.current

        lastRenderedCodeRef.current = processedCode
        lastRenderedThemeRef.current = theme
        lastRenderedVariablesRef.current = themeVariablesKey
        lastRenderedDarkModeRef.current = darkMode
        setSvg(contrastAdjustedSvg)
        setSvgDimensions(extractSvgDimensions(contrastAdjustedSvg))
        if (shouldResetView) {
          resetView()
        }
        setDiagnostic(null)
        onErrorChange?.(null)
        hasRenderedRef.current = true
      } catch (e) {
        if (cancelled) return

        const nextDiagnostic = buildMermaidErrorDiagnostic(e, processedCode)
        console.debug('Mermaid render failed', nextDiagnostic)
        setDiagnostic(nextDiagnostic)
        onErrorChange?.(nextDiagnostic)
        setSvg('')
        setSvgDimensions(null)
        setViewportHeight(null)
        lastRenderedCodeRef.current = ''
      }
    }

    // Debounce the render to avoid rapid re-renders
    // Use shorter debounce if we already have a render (user is typing)
    const debounceMs = hasRenderedRef.current ? 200 : 100
    const timeoutId = setTimeout(() => {
      void render()
    }, debounceMs)

    return () => {
      cancelled = true
      clearTimeout(timeoutId)
    }
  }, [
    code,
    reactId,
    theme,
    themeVariables,
    darkMode,
    svg,
    diagnostic,
    onErrorChange,
    resetView,
    themeVariablesKey,
    backdropColor,
  ])

  const isZoomed = viewTransform.scale > 1.001

  const handleViewportWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (!svg || !isZoomUnlocked) return
      event.preventDefault()
      event.stopPropagation()
      adjustScale(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP, {
        clientX: event.clientX,
        clientY: event.clientY,
        viewport: event.currentTarget,
      })
    },
    [adjustScale, isZoomUnlocked, svg]
  )

  const handleViewportPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isZoomUnlocked || !isZoomed || event.button !== 0) return
      event.preventDefault()
      event.stopPropagation()
      dragStateRef.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        moved: false,
      }
      setIsPanning(true)
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId)
      } catch {
        // Ignore capture failures in unsupported environments.
      }
    },
    [isZoomUnlocked, isZoomed]
  )

  const handleViewportPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()

    const dx = event.clientX - drag.clientX
    const dy = event.clientY - drag.clientY
    if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
      drag.moved = true
      setViewTransform((previous) => ({
        ...previous,
        x: previous.x + dx,
        y: previous.y + dy,
      }))
      drag.clientX = event.clientX
      drag.clientY = event.clientY
    }
  }, [])

  const handleViewportPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    dragStateRef.current = null
    setIsPanning(false)
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    } catch {
      // Ignore capture release failures in unsupported environments.
    }
  }, [])

  const handleViewportPointerCancel = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragStateRef.current = null
    setIsPanning(false)
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    } catch {
      // Ignore capture release failures in unsupported environments.
    }
  }, [])

  const handleContainerClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (isPanning || dragStateRef.current?.moved) {
        dragStateRef.current = null
        event.stopPropagation()
        return
      }
      onClick?.(event)
    },
    [isPanning, onClick]
  )

  const handleZoomLockToggle = useCallback(() => {
    if (isZoomUnlocked) {
      dragStateRef.current = null
      setIsPanning(false)
      setIsZoomUnlocked(false)
      setIsEditingZoom(false)
      resetView()
      return
    }
    setIsZoomUnlocked(true)
  }, [isZoomUnlocked, resetView])

  if (diagnostic) {
    return (
      <div className={`mermaid-error ${className || ''}`} onClick={onClick}>
        <div className="mermaid-error-title">{diagnostic.title}</div>
        <div className="mermaid-error-message">{diagnostic.message}</div>
        {(diagnostic.line || diagnostic.column) && (
          <div className="mermaid-error-location">
            {`Line ${diagnostic.line ?? '?'}${diagnostic.column ? `, column ${diagnostic.column}` : ''}`}
          </div>
        )}
        {diagnostic.hint && <div className="mermaid-error-hint">{diagnostic.hint}</div>}
        {diagnostic.sourceExcerpt && (
          <pre className="mermaid-error-context">{diagnostic.sourceExcerpt}</pre>
        )}
        <details className="mermaid-error-details">
          <summary>Parser details</summary>
          <pre>{diagnostic.rawMessage}</pre>
        </details>
      </div>
    )
  }

  if (!svg) {
    if (!code.trim()) return null
    return (
      <div
        className={`mermaid-loading ${className || ''}`}
        onClick={onClick}
        style={{ fontSize: 10, color: '#999', padding: 4 }}
      >
        Rendering...
      </div>
    )
  }

  const diagramContent = (
    <div
      className={`mermaid-rendered ${className || ''} ${isZoomed ? 'is-zoomed' : ''} ${isPanning ? 'is-panning' : ''} ${isZoomUnlocked ? 'is-zoom-unlocked' : 'is-zoom-locked'}`}
      onClick={handleContainerClick}
    >
      <div
        className="mermaid-zoom-controls"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {allowFullscreen && (
          <button
            type="button"
            className="mermaid-zoom-btn mermaid-fullscreen-btn"
            onMouseDown={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              openFullscreen()
            }}
            aria-label="Open mermaid fullscreen preview"
            title="Open fullscreen preview"
          >
            <i className="fa-solid fa-expand" />
          </button>
        )}
        <button
          type="button"
          className={`mermaid-zoom-lock-btn ${isZoomUnlocked ? 'is-unlocked' : 'is-locked'}`}
          onMouseDown={(event) => {
            event.preventDefault()
            event.stopPropagation()
          }}
          onClick={handleZoomLockToggle}
          aria-label={
            isZoomUnlocked ? 'Lock mermaid zoom controls' : 'Unlock mermaid zoom controls'
          }
          title={isZoomUnlocked ? 'Lock zoom interactions' : 'Unlock zoom interactions'}
          aria-pressed={isZoomUnlocked}
        >
          <i className={`fa-solid ${isZoomUnlocked ? 'fa-lock-open' : 'fa-lock'}`} />
          <span>{isZoomUnlocked ? 'Zoom unlocked' : 'Zoom locked'}</span>
        </button>

        {isZoomUnlocked && (
          <>
            <button
              type="button"
              className="mermaid-zoom-btn"
              onMouseDown={(event) => {
                event.preventDefault()
                event.stopPropagation()
              }}
              onClick={() => {
                if (isEditingZoom) cancelZoomEdit()
                adjustScale(-ZOOM_STEP)
              }}
              disabled={viewTransform.scale <= MIN_ZOOM + 0.001}
              aria-label="Zoom out mermaid diagram"
              title="Zoom out"
            >
              <i className="fa-solid fa-minus" />
            </button>
            <div className={`mermaid-zoom-value ${isEditingZoom ? 'is-editing' : ''}`}>
              <button
                type="button"
                className="mermaid-zoom-value-btn"
                aria-label="Edit mermaid zoom percentage"
                title="Click to edit zoom percentage"
                tabIndex={isEditingZoom ? -1 : 0}
                aria-hidden={isEditingZoom}
                onMouseDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                }}
                onClick={() => setIsEditingZoom(true)}
              >
                {`${Math.round(viewTransform.scale * 100)}%`}
              </button>
              <label className="sr-only" htmlFor={`${reactId}-mermaid-zoom`}>
                Mermaid zoom percentage
              </label>
              <input
                ref={zoomInputRef}
                id={`${reactId}-mermaid-zoom`}
                type="number"
                inputMode="numeric"
                className="mermaid-zoom-inline-input"
                min={Math.round(MIN_ZOOM * 100)}
                max={Math.round(MAX_ZOOM * 100)}
                step={25}
                value={zoomDraft}
                disabled={!isEditingZoom}
                tabIndex={isEditingZoom ? 0 : -1}
                aria-hidden={!isEditingZoom}
                aria-label="Mermaid zoom percentage"
                title="Set zoom percentage"
                onChange={(event) => setZoomDraft(event.target.value)}
                onBlur={(event) => commitZoomDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.blur()
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    cancelZoomEdit()
                  }
                }}
              />
            </div>
            <button
              type="button"
              className="mermaid-zoom-btn"
              onMouseDown={(event) => {
                event.preventDefault()
                event.stopPropagation()
              }}
              onClick={() => {
                if (isEditingZoom) cancelZoomEdit()
                adjustScale(ZOOM_STEP)
              }}
              disabled={viewTransform.scale >= MAX_ZOOM - 0.001}
              aria-label="Zoom in mermaid diagram"
              title="Zoom in"
            >
              <i className="fa-solid fa-plus" />
            </button>
          </>
        )}
      </div>

      <div
        ref={viewportRef}
        className="mermaid-viewport"
        style={
          fitMode === 'fill'
            ? { height: '100%' }
            : viewportHeight
              ? { height: `${viewportHeight}px` }
              : undefined
        }
        onWheel={handleViewportWheel}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerCancel}
      >
        <div
          className="mermaid-canvas-transform"
          style={{
            transform: `translate(${viewTransform.x}px, ${viewTransform.y}px) scale(${viewTransform.scale})`,
          }}
        >
          <div
            ref={canvasRef}
            className="mermaid-canvas"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      </div>
    </div>
  )

  return (
    <>
      {diagramContent}
      {allowFullscreen &&
        fullscreenSnapshot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="modal-overlay mermaid-fullscreen-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Mermaid fullscreen preview"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeFullscreen()
              }
            }}
          >
            <div
              className="modal-content maximized mermaid-fullscreen-modal"
              onMouseDown={(event) => event.stopPropagation()}
            >
              <div className="modal-header mermaid-fullscreen-header">
                <div className="mermaid-fullscreen-title-wrap">
                  <h2 className="mermaid-fullscreen-title">Mermaid Preview</h2>
                  <span className="mermaid-fullscreen-subtitle">
                    Snapshot is frozen while this view is open.
                  </span>
                </div>
                <div className="mermaid-fullscreen-actions">
                  <button
                    type="button"
                    className="mermaid-fullscreen-action-btn"
                    onClick={refreshFullscreenSnapshot}
                    disabled={!hasFullscreenSnapshotDrift}
                    title="Refresh snapshot from latest editor content"
                  >
                    Refresh Snapshot
                  </button>
                  <button
                    type="button"
                    className="mermaid-fullscreen-action-btn"
                    onClick={closeFullscreen}
                    title="Close fullscreen preview"
                    aria-label="Close"
                  >
                    Close
                  </button>
                </div>
              </div>
              <div className="modal-body mermaid-fullscreen-body">
                <MermaidDiagram
                  code={fullscreenSnapshot.code}
                  theme={fullscreenSnapshot.theme}
                  themeVariables={fullscreenSnapshot.themeVariables}
                  darkMode={fullscreenSnapshot.darkMode}
                  allowFullscreen={false}
                  fitMode="fill"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
})
