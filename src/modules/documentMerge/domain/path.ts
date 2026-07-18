export type DocumentPath = readonly string[]

export function compareUtf16(left: string, right: string): number {
  if (left === right) return 0
  return left < right ? -1 : 1
}

function escapeJsonPointerSegment(segment: string): string {
  return segment.replaceAll('~', '~0').replaceAll('/', '~1')
}

export function formatDocumentPath(path: DocumentPath): string {
  return path.length === 0 ? '' : `/${path.map(escapeJsonPointerSegment).join('/')}`
}

export function childPath(path: DocumentPath, segment: string): DocumentPath {
  return [...path, segment]
}
