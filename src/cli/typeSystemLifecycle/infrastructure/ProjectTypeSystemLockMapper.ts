import type { ProjectTypeSystemLock } from '../domain/ProjectTypeSystemLock'

export class ProjectTypeSystemLockMapper {
  static toJson(lock: ProjectTypeSystemLock): string {
    return `${JSON.stringify(lock.toDTO(), null, 2)}\n`
  }
}
