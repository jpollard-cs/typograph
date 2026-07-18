import type { UseCaseResult } from '../../shared/application/result'

export interface DocumentSource {
  readonly filePath: string
  readonly sha256: string
  readonly value: unknown
}

export type DocumentComparisonFileFailure =
  | {
      readonly causeCode: string
      readonly code: 'source-read-failed'
      readonly filePath: string
      readonly message: string
    }
  | {
      readonly causeCode: string
      readonly code: 'artifact-already-exists' | 'artifact-write-failed'
      readonly filePath: string
      readonly message: string
    }

export interface DocumentSourceReader {
  readDocumentSource({
    filePath,
  }: {
    readonly filePath: string
  }): Promise<UseCaseResult<DocumentSource, DocumentComparisonFileFailure>>
}

export interface CreateOnlyDocumentArtifactRepository {
  createArtifact({
    content,
    filePath,
  }: {
    readonly content: string
    readonly filePath: string
  }): Promise<UseCaseResult<{ readonly filePath: string }, DocumentComparisonFileFailure>>
}
