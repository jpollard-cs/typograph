import { RenderMermaidPngUseCase } from './application/RenderMermaidPngUseCase'
import { ChromiumMermaidPngRenderer } from './infrastructure/ChromiumMermaidPngRenderer'
import {
  FileSystemMermaidPngRepository,
  FileSystemMermaidSourceReader,
} from './infrastructure/FileSystemMermaidRendering'

import type {
  RenderMermaidPngFailure,
  RenderMermaidPngRequest,
  RenderMermaidPngSuccess,
} from './domain/mermaidPng'
import type { UseCaseResult } from '../shared/application/result'

export interface RenderMermaidPng {
  execute(
    request: RenderMermaidPngRequest
  ): Promise<UseCaseResult<RenderMermaidPngSuccess, RenderMermaidPngFailure>>
}

export interface MermaidRenderingUseCases {
  readonly renderMermaidPng: RenderMermaidPng
}

export function createMermaidRenderingUseCases(request: {
  env: NodeJS.ProcessEnv
  platform: NodeJS.Platform
  runtimeDirectory: string
}): MermaidRenderingUseCases {
  return {
    renderMermaidPng: new RenderMermaidPngUseCase({
      images: new FileSystemMermaidPngRepository(),
      renderer: new ChromiumMermaidPngRenderer({
        env: request.env,
        platform: request.platform,
        runtimeDirectory: request.runtimeDirectory,
        timeoutMs: 30_000,
      }),
      sources: new FileSystemMermaidSourceReader(),
    }),
  }
}

export type {
  BrowserSelection,
  MermaidPngBackground,
  RenderMermaidPngFailure,
  RenderMermaidPngRequest,
  RenderMermaidPngSuccess,
  TMermaidTheme,
} from './domain/mermaidPng'
export {
  MERMAID_PNG_SCALE_MAX,
  MERMAID_PNG_SCALE_MIN,
  MERMAID_PNG_THEMES,
} from './domain/mermaidPng'
