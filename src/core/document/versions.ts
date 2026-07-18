interface SemVer {
  major: number
  minor: number
  patch: number
  prerelease: string[]
}

const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/

function parseSemVer(value: string): SemVer {
  const match = SEMVER_PATTERN.exec(value)
  if (!match) throw new Error(`Invalid semantic version '${value}'`)

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4]?.split('.') ?? [],
  }
}

function compareIdentifier(left: string, right: string): number {
  const leftNumeric = /^\d+$/.test(left)
  const rightNumeric = /^\d+$/.test(right)
  if (leftNumeric && rightNumeric) return Number(left) - Number(right)
  if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1
  return left < right ? -1 : left > right ? 1 : 0
}

/** Compare exact semantic versions according to SemVer precedence. */
export function compareSemVer(leftValue: string, rightValue: string): number {
  const left = parseSemVer(leftValue)
  const right = parseSemVer(rightValue)

  for (const key of ['major', 'minor', 'patch'] as const) {
    const difference = left[key] - right[key]
    if (difference !== 0) return difference
  }

  if (left.prerelease.length === 0 || right.prerelease.length === 0) {
    if (left.prerelease.length === right.prerelease.length) return 0
    return left.prerelease.length === 0 ? 1 : -1
  }

  const length = Math.max(left.prerelease.length, right.prerelease.length)
  for (let index = 0; index < length; index += 1) {
    const leftIdentifier = left.prerelease[index]
    const rightIdentifier = right.prerelease[index]
    if (leftIdentifier === undefined || rightIdentifier === undefined) {
      if (leftIdentifier === rightIdentifier) return 0
      return leftIdentifier === undefined ? -1 : 1
    }
    const difference = compareIdentifier(leftIdentifier, rightIdentifier)
    if (difference !== 0) return difference
  }

  return 0
}
