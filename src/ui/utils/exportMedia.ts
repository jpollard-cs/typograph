/**
 * Browser helpers for copying text/images and downloading rendered preview media.
 * Only operates on in-memory blobs / DOM nodes the user can already see.
 */

export type ClipboardWriteResult =
  | { readonly ok: true }
  | {
      readonly ok: false
      readonly reason: 'unsupported' | 'denied' | 'failed'
      readonly message: string
    }

export type PngClipboardResult =
  | { readonly ok: true }
  | {
      readonly ok: false
      readonly reason: 'unsupported' | 'denied' | 'failed'
      readonly message: string
    }

const DEFAULT_EXPORT_SCALE = 2
const MIN_EXPORT_SCALE = 2
const MAX_EXPORT_SCALE = 3

export function resolveExportScale(devicePixelRatio?: number): number {
  const dpr =
    typeof devicePixelRatio === 'number' &&
    Number.isFinite(devicePixelRatio) &&
    devicePixelRatio > 0
      ? devicePixelRatio
      : typeof window !== 'undefined' &&
          typeof window.devicePixelRatio === 'number' &&
          Number.isFinite(window.devicePixelRatio) &&
          window.devicePixelRatio > 0
        ? window.devicePixelRatio
        : DEFAULT_EXPORT_SCALE
  return Math.min(MAX_EXPORT_SCALE, Math.max(MIN_EXPORT_SCALE, Math.round(dpr)))
}

export function buildTimestampedFilename(prefix: 'mermaid' | 'chart', at = new Date()): string {
  const stamp = [
    at.getFullYear(),
    String(at.getMonth() + 1).padStart(2, '0'),
    String(at.getDate()).padStart(2, '0'),
    '-',
    String(at.getHours()).padStart(2, '0'),
    String(at.getMinutes()).padStart(2, '0'),
    String(at.getSeconds()).padStart(2, '0'),
  ].join('')
  return `${prefix}-${stamp}.png`
}

export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export async function copyTextToClipboard(text: string): Promise<ClipboardWriteResult> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return { ok: true }
    }
  } catch (error) {
    return {
      ok: false,
      reason: 'denied',
      message: error instanceof Error ? error.message : 'Clipboard permission denied.',
    }
  }

  if (typeof document === 'undefined') {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Clipboard is unavailable in this environment.',
    }
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const succeeded = document.execCommand('copy')
    textarea.remove()
    if (!succeeded) {
      return { ok: false, reason: 'failed', message: 'Could not copy text to the clipboard.' }
    }
    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      reason: 'failed',
      message: error instanceof Error ? error.message : 'Could not copy text to the clipboard.',
    }
  }
}

export function supportsPngClipboardWrite(): boolean {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.write) return false
  if (typeof ClipboardItem === 'undefined') return false
  // Safari historically rejects image ClipboardItem writes outside narrow gestures / versions.
  try {
    return typeof ClipboardItem.prototype !== 'undefined'
  } catch {
    return false
  }
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<PngClipboardResult> {
  if (!supportsPngClipboardWrite()) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Copying images is not supported in this browser. Download the PNG instead.',
    }
  }

  try {
    const pngBlob =
      blob.type === 'image/png' ? blob : new Blob([await blob.arrayBuffer()], { type: 'image/png' })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not copy PNG to the clipboard.'
    const denied = /not allowed|permission|denied|secure/i.test(message)
    return {
      ok: false,
      reason: denied ? 'denied' : 'failed',
      message: denied
        ? 'Clipboard permission denied. Download the PNG instead.'
        : 'Could not copy PNG to the clipboard. Download the PNG instead.',
    }
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Browser did not encode a PNG blob.'))
        return
      }
      resolve(blob)
    }, 'image/png')
  })
}

/**
 * Rasterize an SVG markup string to a high-resolution PNG via an offscreen canvas.
 * Prefer this over DOM screenshots so output tracks intrinsic SVG geometry.
 */
export async function rasterizeSvgMarkupToPng({
  svgMarkup,
  scale = resolveExportScale(),
  background = '#ffffff',
  padding = 16,
}: {
  readonly svgMarkup: string
  readonly scale?: number
  readonly background?: 'transparent' | `#${string}`
  readonly padding?: number
}): Promise<Blob> {
  const documentNode = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml')
  if (documentNode.querySelector('parsererror')) {
    throw new Error('SVG markup could not be parsed.')
  }

  const svg = documentNode.documentElement
  const viewBox =
    svg
      .getAttribute('viewBox')
      ?.trim()
      .split(/[\s,]+/) ?? []
  const viewBoxWidth = viewBox.length === 4 ? Number.parseFloat(viewBox[2]) : NaN
  const viewBoxHeight = viewBox.length === 4 ? Number.parseFloat(viewBox[3]) : NaN
  const attrWidth = Number.parseFloat(svg.getAttribute('width') ?? '')
  const attrHeight = Number.parseFloat(svg.getAttribute('height') ?? '')
  const contentWidth =
    Number.isFinite(viewBoxWidth) && viewBoxWidth > 0
      ? viewBoxWidth
      : Number.isFinite(attrWidth) && attrWidth > 0
        ? attrWidth
        : NaN
  const contentHeight =
    Number.isFinite(viewBoxHeight) && viewBoxHeight > 0
      ? viewBoxHeight
      : Number.isFinite(attrHeight) && attrHeight > 0
        ? attrHeight
        : NaN

  if (!Number.isFinite(contentWidth) || !Number.isFinite(contentHeight)) {
    throw new Error('SVG is missing usable width/height.')
  }

  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svg.setAttribute('width', String(contentWidth))
  svg.setAttribute('height', String(contentHeight))
  const serialized = new XMLSerializer().serializeToString(svg)

  const image = new Image()
  image.decoding = 'async'
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`
  await new Promise<void>((resolve, reject) => {
    image.addEventListener('load', () => resolve(), { once: true })
    image.addEventListener('error', () => reject(new Error('Browser could not decode SVG.')), {
      once: true,
    })
  })

  const width = Math.max(1, Math.ceil((contentWidth + padding * 2) * scale))
  const height = Math.max(1, Math.ceil((contentHeight + padding * 2) * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Browser did not provide a 2D canvas context.')

  if (background !== 'transparent') {
    context.fillStyle = background
    context.fillRect(0, 0, width, height)
  }
  context.scale(scale, scale)
  context.drawImage(image, padding, padding, contentWidth, contentHeight)
  return canvasToPngBlob(canvas)
}

/**
 * Export a rendered canvas (e.g. Chart.js) at a target CSS×scale resolution.
 */
export async function rasterizeCanvasToPngBlob(
  source: HTMLCanvasElement,
  {
    scale = resolveExportScale(),
    background,
  }: {
    readonly scale?: number
    readonly background?: string
  } = {}
): Promise<Blob> {
  const cssWidth = source.clientWidth > 0 ? source.clientWidth : source.width
  const cssHeight = source.clientHeight > 0 ? source.clientHeight : source.height
  const targetWidth = Math.max(1, Math.round(cssWidth * scale))
  const targetHeight = Math.max(1, Math.round(cssHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Browser did not provide a 2D canvas context.')

  if (background) {
    context.fillStyle = background
    context.fillRect(0, 0, targetWidth, targetHeight)
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, targetWidth, targetHeight)
  return canvasToPngBlob(canvas)
}

const STYLE_PROPERTIES_TO_COPY = [
  'align-items',
  'background',
  'background-color',
  'border',
  'border-collapse',
  'border-color',
  'border-radius',
  'border-style',
  'border-top-color',
  'border-top-style',
  'border-top-width',
  'border-width',
  'box-sizing',
  'color',
  'column-gap',
  'display',
  'flex',
  'flex-direction',
  'flex-shrink',
  'flex-wrap',
  'font',
  'font-size',
  'font-variant-numeric',
  'font-weight',
  'gap',
  'grid-template-columns',
  'height',
  'justify-content',
  'justify-items',
  'justify-self',
  'letter-spacing',
  'line-height',
  'margin',
  'max-height',
  'max-width',
  'min-height',
  'min-width',
  'opacity',
  'overflow',
  'overflow-x',
  'overflow-y',
  'padding',
  'position',
  'row-gap',
  'text-align',
  'text-decoration',
  'vertical-align',
  'visibility',
  'white-space',
  'width',
] as const

function copyComputedStyles(source: Element, target: HTMLElement | SVGElement): void {
  const computed = getComputedStyle(source)
  for (const property of STYLE_PROPERTIES_TO_COPY) {
    const value = computed.getPropertyValue(property)
    if (value) target.style.setProperty(property, value)
  }
  // Preserve series color custom properties used by chart legends.
  for (let index = 0; index < computed.length; index += 1) {
    const property = computed.item(index)
    if (property.startsWith('--')) {
      target.style.setProperty(property, computed.getPropertyValue(property))
    }
  }
}

function cloneElementForExport(source: Element, filter?: (node: Node) => boolean): Element | null {
  if (filter && !filter(source)) return null

  if (source instanceof HTMLCanvasElement) {
    const image = document.createElement('img')
    image.alt = ''
    image.src = source.toDataURL('image/png')
    const cssWidth = source.clientWidth > 0 ? source.clientWidth : source.width
    const cssHeight = source.clientHeight > 0 ? source.clientHeight : source.height
    image.width = cssWidth
    image.height = cssHeight
    image.style.display = 'block'
    image.style.width = `${cssWidth}px`
    image.style.height = `${cssHeight}px`
    copyComputedStyles(source, image)
    image.style.display = 'block'
    return image
  }

  const clone = source.cloneNode(false) as Element
  if (clone instanceof HTMLElement || clone instanceof SVGElement) {
    copyComputedStyles(source, clone)
  }

  for (const child of Array.from(source.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) {
      clone.appendChild(child.cloneNode(true))
      continue
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue
    const clonedChild = cloneElementForExport(child as Element, filter)
    if (clonedChild) clone.appendChild(clonedChild)
  }

  return clone
}

function isConstrainedOverflowValue(value: string): boolean {
  return Boolean(value) && value !== 'visible' && value !== 'clip'
}

/**
 * In-app scrollports (overflow / max-height) must not clip PNG captures.
 * Expand those constraints on the export clone so foreignObject paints full content
 * (e.g. an expanded chart data table that scrolls on screen).
 */
export function expandOverflowForExportClone(root: HTMLElement): void {
  const all = new Set<HTMLElement>([root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))])

  for (const el of all) {
    // Keep replaced canvas bitmaps at their captured pixel box.
    if (el.tagName === 'IMG' || el.tagName === 'CANVAS') continue

    const overflow = el.style.overflow
    const overflowX = el.style.overflowX || overflow
    const overflowY = el.style.overflowY || overflow
    const maxHeight = el.style.maxHeight
    const isScrollPort =
      isConstrainedOverflowValue(overflowX) ||
      isConstrainedOverflowValue(overflowY) ||
      (Boolean(maxHeight) && maxHeight !== 'none')

    if (!isScrollPort && el !== root) continue

    el.style.maxHeight = 'none'
    el.style.overflow = 'visible'
    el.style.overflowX = 'visible'
    el.style.overflowY = 'visible'
    // Used height on a scrollport is the clipped viewport; let content define height.
    if (isScrollPort) {
      el.style.height = 'auto'
    }
  }
}

function measureExportCloneSize(
  clone: HTMLElement,
  {
    width,
  }: {
    readonly width: number
  }
): { width: number; height: number } {
  const host = document.createElement('div')
  host.style.cssText =
    'position:fixed;left:-100000px;top:0;width:auto;height:auto;overflow:visible;visibility:hidden;pointer-events:none;'
  clone.style.width = `${width}px`
  clone.style.height = 'auto'
  clone.style.maxHeight = 'none'
  clone.style.overflow = 'visible'
  clone.style.margin = '0'
  host.appendChild(clone)
  document.body.appendChild(host)
  try {
    return {
      width: Math.max(1, Math.ceil(Math.max(clone.scrollWidth, clone.offsetWidth, width))),
      height: Math.max(1, Math.ceil(Math.max(clone.scrollHeight, clone.offsetHeight))),
    }
  } finally {
    host.remove()
  }
}

/**
 * Rasterize a live DOM subtree to PNG (SVG foreignObject + canvas draw).
 * Canvas nodes are replaced with bitmap snapshots so Chart.js plots survive.
 * Nested overflow/max-height scrollports are expanded on the clone so captures
 * include clipped on-screen content (e.g. full expanded chart tables).
 */
export async function rasterizeElementToPng(
  element: HTMLElement,
  {
    scale = resolveExportScale(),
    background,
    filter,
    padding = 0,
  }: {
    readonly scale?: number
    readonly background?: string
    readonly filter?: (node: Node) => boolean
    readonly padding?: number
  } = {}
): Promise<Blob> {
  const clone = cloneElementForExport(element, filter)
  if (!(clone instanceof HTMLElement)) {
    throw new Error('Export root could not be cloned.')
  }

  expandOverflowForExportClone(clone)
  const fallbackWidth = Math.max(1, Math.ceil(element.scrollWidth || element.clientWidth || 1))
  const fallbackHeight = Math.max(1, Math.ceil(element.scrollHeight || element.clientHeight || 1))
  const measured = measureExportCloneSize(clone, { width: fallbackWidth })
  // Prefer the expanded clone measure (full scrollport content). Floor on the source box so
  // environments without layout still produce a sensible bitmap.
  const width = Math.max(measured.width, fallbackWidth)
  const height = Math.max(measured.height, fallbackHeight)

  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  clone.style.boxSizing = 'border-box'
  clone.style.width = `${width}px`
  clone.style.height = `${height}px`
  clone.style.maxHeight = 'none'
  clone.style.overflow = 'visible'
  clone.style.margin = '0'

  const serialized = new XMLSerializer().serializeToString(clone)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <foreignObject width="100%" height="100%">${serialized}</foreignObject>
</svg>`
  const image = new Image()
  image.decoding = 'async'
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await new Promise<void>((resolve, reject) => {
    image.addEventListener('load', () => resolve(), { once: true })
    image.addEventListener(
      'error',
      () => reject(new Error('Browser could not decode the exported visualization.')),
      { once: true }
    )
  })

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil((width + padding * 2) * scale))
  canvas.height = Math.max(1, Math.ceil((height + padding * 2) * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Browser did not provide a 2D canvas context.')

  if (background) {
    context.fillStyle = background
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.scale(scale, scale)
  context.drawImage(image, padding, padding, width, height)
  return canvasToPngBlob(canvas)
}
