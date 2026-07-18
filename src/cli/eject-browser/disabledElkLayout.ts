export function elkLayout(): Promise<never> {
  return Promise.reject(
    new Error('Automatic layout is unavailable in an ejected read-only diagram')
  )
}

export function elkLayoutInWorker(): Promise<never> {
  return Promise.reject(
    new Error('Automatic layout is unavailable in an ejected read-only diagram')
  )
}
