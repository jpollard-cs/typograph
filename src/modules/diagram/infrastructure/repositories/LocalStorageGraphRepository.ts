import { GraphDoc } from '../../../../core/graphSchema'
import { GraphDocument } from '../../domain/models/GraphDocument'
import { IGraphRepository } from '../../domain/repositories/IGraphRepository'
import { DomainError, DomainErrors } from '../../domain/shared/DomainError'
import { GraphId } from '../../domain/shared/EntityId'
import { Result } from '../../domain/shared/Result'
import { GraphDocumentMapper } from '../mappers/GraphDocumentMapper'

import type { ZodIssue } from 'zod'

function formatValidationErrors(issues: ZodIssue[]): string {
  return issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ')
}

export class LocalStorageGraphRepository implements IGraphRepository {
  private readonly STORAGE_KEY = 'diagram-manager.doc'

  async save(doc: GraphDocument): Promise<Result<void, DomainError>> {
    try {
      await Promise.resolve()
      const dto = GraphDocumentMapper.toDTO(doc)
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(dto))
      return Result.ok()
    } catch (error) {
      return Result.fail(DomainErrors.saveFailed((error as Error).message))
    }
  }

  async findById(id: GraphId | string): Promise<Result<GraphDocument | null, DomainError>> {
    try {
      await Promise.resolve()
      const raw = localStorage.getItem(this.STORAGE_KEY)
      if (!raw) return Result.ok(null)

      // Parse and validate with Zod schema to ensure nodes/edges/events are always arrays
      const parsed = JSON.parse(raw)
      const validation = GraphDoc.safeParse(parsed)

      if (!validation.success) {
        return Result.fail(
          DomainErrors.deserializationFailed(formatValidationErrors(validation.error.issues))
        )
      }

      const dto = validation.data
      const doc = GraphDocumentMapper.toDomain(dto)

      // Check ID match? For single-doc local mode, we ignore mismatch or 'current'
      // If strict: if (doc.id.toString() !== id.toString()) return Result.ok(null);

      return Result.ok(doc)
    } catch (error) {
      console.error(error)
      return Result.fail(DomainErrors.loadFailed((error as Error).message))
    }
  }

  async findByUserId(_userId: string): Promise<Result<GraphDocument[], DomainError>> {
    const res = await this.findById('current')
    if (res.isFailure()) return Result.fail(res.getError())
    const doc = res.getValue()
    return Result.ok(doc ? [doc] : [])
  }

  async delete(_id: string): Promise<Result<void, DomainError>> {
    await Promise.resolve()
    localStorage.removeItem(this.STORAGE_KEY)
    return Result.ok()
  }

  async listRecent(_limit: number): Promise<Result<GraphDocument[], DomainError>> {
    return this.findByUserId('any')
  }
}
