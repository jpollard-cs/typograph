export type UseCaseResult<Value, Failure> =
  { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly error: Failure }

export function success<Value>(value: Value): UseCaseResult<Value, never> {
  return { ok: true, value }
}

export function failure<Failure>(error: Failure): UseCaseResult<never, Failure> {
  return { ok: false, error }
}
