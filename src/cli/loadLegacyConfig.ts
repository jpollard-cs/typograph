import { readFile } from 'node:fs/promises'
import * as path from 'node:path'

import { DEFAULT_CONFIG, TypographConfig, type TTypographConfig } from '../core/config'

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

export async function loadLegacyConfig(
  startDirectory: string = process.cwd()
): Promise<TTypographConfig> {
  let current = path.resolve(startDirectory)

  while (true) {
    const configPath = path.join(current, 'typograph.json')
    try {
      const content = await readFile(configPath, 'utf8')
      const raw = JSON.parse(content) as unknown
      return TypographConfig.parse(raw)
    } catch (error) {
      if (!isNodeError(error) || error.code !== 'ENOENT') throw error
    }

    const parent = path.dirname(current)
    if (parent === current) return DEFAULT_CONFIG
    current = parent
  }
}
