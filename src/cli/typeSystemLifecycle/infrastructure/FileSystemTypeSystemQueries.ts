import { lstat } from 'node:fs/promises'
import * as path from 'node:path'

import { ProjectTypeSystemError, resolveProjectTypeSystemForLock } from '../../projectTypeSystem'
import {
  findProjectRoot,
  loadProfileFileWithBytes,
  loadTypePackFileWithBytes,
  PROJECT_LOCK_FILENAME,
  type LoadedArtifactFile,
} from '../../typeSystemFiles'

import type { TProfile, TTypePack } from '../../../core/typeSystem/schemas'
import type {
  InspectProjectLockRequest,
  LoadArtifactRequest,
  ProjectLockTarget,
  ResolvedProjectForLock,
  ResolveProjectForLockRequest,
  TypeSystemQueries,
} from '../application/ports'

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

export class FileSystemTypeSystemQueries implements TypeSystemQueries {
  async inspectProjectLock(request: InspectProjectLockRequest): Promise<ProjectLockTarget> {
    const projectRoot = await findProjectRoot(request.startDirectory)
    if (!projectRoot) {
      throw new ProjectTypeSystemError(
        'project-not-found',
        `No typograph.config.json was found above '${request.startDirectory}'`
      )
    }

    const filePath = path.join(projectRoot, PROJECT_LOCK_FILENAME)
    try {
      await lstat(filePath)
      return { status: 'present', filePath }
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        return { status: 'absent', filePath }
      }
      throw error
    }
  }

  loadProfile(request: LoadArtifactRequest): Promise<LoadedArtifactFile<TProfile>> {
    return loadProfileFileWithBytes(request.sourceFile)
  }

  loadTypePack(request: LoadArtifactRequest): Promise<LoadedArtifactFile<TTypePack>> {
    return loadTypePackFileWithBytes(request.sourceFile)
  }

  async resolveProjectForLock(
    request: ResolveProjectForLockRequest
  ): Promise<ResolvedProjectForLock> {
    const project = await resolveProjectTypeSystemForLock(request.startDirectory, {
      includeUserArtifacts: request.includeUserArtifacts,
      userPaths: request.userPaths,
    })
    const lock: ResolvedProjectForLock['lock'] = project.files.lockfile
      ? {
          status: 'present',
          filePath: project.files.lockfile.filePath,
          integrity: project.files.lockfile.integrity,
        }
      : {
          status: 'absent',
          filePath: path.join(project.files.root, PROJECT_LOCK_FILENAME),
        }

    return {
      lock,
      profiles: project.resolvedProfiles,
      projectRoot: project.files.root,
      resolution: project.resolution,
    }
  }
}
