import { normalizeSvgMarkupForXmlParse } from './normalizeSvgMarkup'
import { extractMermaidSvgDimensions } from './svgDimensions'

const MERMAID_PNG_PADDING = 24
const MAX_MERMAID_PNG_DIMENSION = 16_384
const MAX_MERMAID_PNG_PIXELS = 64 * 1024 * 1024
const MAX_MERMAID_SVG_BYTES = 16 * 1024 * 1024

export type MermaidPngBackground = 'transparent' | `#${string}`

export type MermaidPngRasterFailure =
  | { readonly code: 'image-too-large'; readonly message: string }
  | { readonly code: 'rasterization-failed'; readonly message: string }

export type MermaidPngRasterResult =
  | {
      readonly ok: true
      readonly value: { readonly blob: Blob; readonly height: number; readonly width: number }
    }
  | { readonly ok: false; readonly error: MermaidPngRasterFailure }

function failure(error: MermaidPngRasterFailure): MermaidPngRasterResult {
  return { ok: false, error }
}

function serializeForRasterization(
  svgMarkup: string,
  width: number,
  height: number
): string | null {
  const normalizedMarkup = normalizeSvgMarkupForXmlParse(svgMarkup)
  const documentNode = new DOMParser().parseFromString(normalizedMarkup, 'image/svg+xml')
  if (documentNode.querySelector('parsererror')) return null

  const svg = documentNode.documentElement
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.style.maxWidth = 'none'
  svg.style.backgroundColor = 'transparent'
  return new XMLSerializer().serializeToString(svg)
}

async function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.decoding = 'async'
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`
  await new Promise<void>((resolve, reject) => {
    image.addEventListener('load', () => resolve(), { once: true })
    image.addEventListener('error', () => reject(new Error('Browser could not decode SVG')), {
      once: true,
    })
  })
  return image
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function rasterizeMermaidSvgToPng({
  background,
  scale,
  svgMarkup,
}: {
  background: MermaidPngBackground
  scale: number
  svgMarkup: string
}): Promise<MermaidPngRasterResult> {
  const dimensions = extractMermaidSvgDimensions(svgMarkup)
  if (!dimensions) {
    return failure({
      code: 'rasterization-failed',
      message: 'Mermaid produced SVG without usable dimensions.',
    })
  }

  const contentWidth = Math.ceil(dimensions.width)
  const contentHeight = Math.ceil(dimensions.height)
  const width = Math.ceil((contentWidth + MERMAID_PNG_PADDING * 2) * scale)
  const height = Math.ceil((contentHeight + MERMAID_PNG_PADDING * 2) * scale)
  if (
    width > MAX_MERMAID_PNG_DIMENSION ||
    height > MAX_MERMAID_PNG_DIMENSION ||
    width * height > MAX_MERMAID_PNG_PIXELS
  ) {
    return failure({
      code: 'image-too-large',
      message: `Rendered image would be ${width}x${height}px; reduce --scale or simplify the diagram.`,
    })
  }

  const serializedSvg = serializeForRasterization(svgMarkup, contentWidth, contentHeight)
  if (!serializedSvg) {
    return failure({
      code: 'rasterization-failed',
      message:
        'Mermaid SVG could not be converted to PNG. Labels that use HTML inside the diagram (for example <br> line breaks) are normalized automatically; if this still fails, the SVG likely contains other markup the PNG exporter cannot load as an image.',
    })
  }
  if (new Blob([serializedSvg]).size > MAX_MERMAID_SVG_BYTES) {
    return failure({
      code: 'image-too-large',
      message: 'Rendered SVG exceeds 16 MiB; simplify the diagram before creating a PNG.',
    })
  }

  try {
    const image = await loadSvgImage(serializedSvg)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Browser did not provide a 2D canvas context')

    if (background !== 'transparent') {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
    }
    context.scale(scale, scale)
    context.drawImage(image, MERMAID_PNG_PADDING, MERMAID_PNG_PADDING, contentWidth, contentHeight)

    const blob = await canvasBlob(canvas)
    if (!blob) throw new Error('Browser did not encode the rendered canvas')
    return { ok: true, value: { blob, height, width } }
  } catch (error) {
    return failure({
      code: 'rasterization-failed',
      message: `Browser could not rasterize the Mermaid SVG: ${
        error instanceof Error ? error.message : String(error)
      }`,
    })
  }
}
