export const DESCRIPTION_FIND_REQUEST_EVENT = 'typograph:description-find-request'

export interface DescriptionFindRequestDetail {
  readonly replace?: boolean
}

export function requestDescriptionFind(options?: DescriptionFindRequestDetail): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<DescriptionFindRequestDetail>(DESCRIPTION_FIND_REQUEST_EVENT, {
      detail: { replace: options?.replace === true },
    })
  )
}

export function isDescriptionFindRequestEvent(
  event: Event
): event is CustomEvent<DescriptionFindRequestDetail> {
  return (
    event.type === DESCRIPTION_FIND_REQUEST_EVENT &&
    typeof CustomEvent !== 'undefined' &&
    event instanceof CustomEvent
  )
}
