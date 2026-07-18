export interface MermaidSvgDimensions {
  readonly aspect: number
  readonly height: number
  readonly width: number
}

function parseSvgDimension(value: string | undefined): number | null {
  if (!value || value.includes('%')) return null
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export function extractMermaidSvgDimensions(svgMarkup: string): MermaidSvgDimensions | null {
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

  const width = parseSvgDimension(svgMarkup.match(/\bwidth=["']([^"']+)["']/i)?.[1])
  const height = parseSvgDimension(svgMarkup.match(/\bheight=["']([^"']+)["']/i)?.[1])
  return width && height ? { width, height, aspect: width / height } : null
}
