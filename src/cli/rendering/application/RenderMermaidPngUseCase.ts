import { success, type UseCaseResult } from '../../shared/application/result'

import type { MermaidPngRenderingDependencies } from './ports'
import type {
  RenderMermaidPngFailure,
  RenderMermaidPngRequest,
  RenderMermaidPngSuccess,
} from '../domain/mermaidPng'

export class RenderMermaidPngUseCase {
  readonly #dependencies: MermaidPngRenderingDependencies

  constructor(dependencies: MermaidPngRenderingDependencies) {
    this.#dependencies = dependencies
  }

  async execute(
    request: RenderMermaidPngRequest
  ): Promise<UseCaseResult<RenderMermaidPngSuccess, RenderMermaidPngFailure>> {
    const source = await this.#dependencies.sources.read({ filePath: request.sourceFile })
    if (!source.ok) return source

    const availableOutput = await this.#dependencies.images.checkCanCreate({
      filePath: request.outputFile,
    })
    if (!availableOutput.ok) return availableOutput

    const rendered = await this.#dependencies.renderer.render({
      background: request.background,
      browser: request.browser,
      scale: request.scale,
      source: source.value,
      theme: request.theme,
    })
    if (!rendered.ok) return rendered

    const persisted = await this.#dependencies.images.create({
      bytes: rendered.value.bytes,
      filePath: request.outputFile,
    })
    if (!persisted.ok) return persisted

    return success({
      bytes: rendered.value.bytes.byteLength,
      height: rendered.value.height,
      layoutEngine: rendered.value.layoutEngine,
      outputFile: persisted.value.filePath,
      scale: request.scale,
      sourceFile: source.value.filePath,
      theme: request.theme,
      width: rendered.value.width,
    })
  }
}
