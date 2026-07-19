import { createHash } from 'node:crypto'
import * as path from 'node:path'

import { DocumentFileError, readDocumentJson, writeNewDocumentFile } from '../../documentFiles'
import { errorMessage } from '../../io'
import { failure, success } from '../../shared/application/result'

import type {
  CreateOnlyDocumentArtifactRepository,
  DocumentComparisonFileFailure,
  DocumentSourceReader,
} from '../application/ports'

function causeCode(error: unknown): string {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'unknown'
}

export class FileSystemDocumentComparison
  implements DocumentSourceReader, CreateOnlyDocumentArtifactRepository
{
  async readDocumentSource({ filePath }: { readonly filePath: string }) {
    try {
      const source = await readDocumentJson(filePath)
      return success({
        filePath: source.filePath,
        sha256: createHash('sha256').update(source.bytes).digest('hex'),
        value: source.value,
      })
    } catch (error) {
      return failure<DocumentComparisonFileFailure>({
        causeCode: causeCode(error),
        code: 'source-read-failed',
        filePath: path.resolve(filePath),
        message: errorMessage(error),
      })
    }
  }

  async createArtifact({
    content,
    filePath,
  }: {
    readonly content: string
    readonly filePath: string
  }) {
    const resolvedPath = path.resolve(filePath)
    try {
      await writeNewDocumentFile(resolvedPath, content)
      return success({ filePath: resolvedPath })
    } catch (error) {
      return failure<DocumentComparisonFileFailure>({
        causeCode: causeCode(error),
        code:
          error instanceof DocumentFileError && error.code === 'file-exists'
            ? 'artifact-already-exists'
            : 'artifact-write-failed',
        filePath: resolvedPath,
        message: errorMessage(error),
      })
    }
  }
}
