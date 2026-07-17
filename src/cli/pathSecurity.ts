import path from 'node:path'

interface PathSemantics {
  readonly sep: string
  isAbsolute(value: string): boolean
  relative(from: string, to: string): string
}

interface IsContainedPathOptions {
  allowRoot?: boolean
  pathSemantics?: PathSemantics
}

export function isContainedPath(
  root: string,
  candidate: string,
  options: IsContainedPathOptions = {}
): boolean {
  const pathSemantics = options.pathSemantics ?? path
  const relative = pathSemantics.relative(root, candidate)

  if (relative === '') return options.allowRoot === true

  return (
    relative !== '..' &&
    !relative.startsWith(`..${pathSemantics.sep}`) &&
    !pathSemantics.isAbsolute(relative)
  )
}
