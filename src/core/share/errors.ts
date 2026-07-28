export type RemoteDocumentErrorCode =
  | 'invalid-url'
  | 'blocked-protocol'
  | 'blocked-host'
  | 'blocked-credentials'
  | 'redirect-blocked'
  | 'http-error'
  | 'file-too-large'
  | 'invalid-content-type'
  | 'invalid-json'
  | 'integrity-mismatch'
  | 'fetch-failed'

export class RemoteDocumentError extends Error {
  readonly code: RemoteDocumentErrorCode

  constructor(code: RemoteDocumentErrorCode, message: string) {
    super(message)
    this.name = 'RemoteDocumentError'
    this.code = code
  }
}
