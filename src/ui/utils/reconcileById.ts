export function reconcileById<T extends { id: string }>(
  current: T[],
  candidates: T[],
  isEqual: (candidate: T, current: T) => boolean
): T[] {
  if (current === candidates) return current

  const currentById = new Map<string, T>()
  current.forEach((item) => currentById.set(item.id, item))

  let reconciled: T[] | undefined
  candidates.forEach((candidate, index) => {
    const existing = currentById.get(candidate.id)
    const next = existing && isEqual(candidate, existing) ? existing : candidate

    if (!reconciled && next !== current[index]) {
      reconciled = current.slice(0, index)
    }
    reconciled?.push(next)
  })

  if (reconciled) return reconciled
  return current.length === candidates.length ? current : current.slice(0, candidates.length)
}
