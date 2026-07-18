export function reconcileById<T extends { id: string }>(
  current: T[],
  candidates: T[],
  isEqual: (candidate: T, current: T) => boolean
): T[] {
  const currentById = new Map(current.map((item) => [item.id, item]))
  let changed = current.length !== candidates.length

  const reconciled = candidates.map((candidate, index) => {
    const existing = currentById.get(candidate.id)
    const next = existing && isEqual(candidate, existing) ? existing : candidate

    if (next !== current[index]) changed = true
    return next
  })

  return changed ? reconciled : current
}
