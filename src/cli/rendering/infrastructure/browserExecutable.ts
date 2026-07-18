import { constants } from 'node:fs'
import { access, realpath, stat } from 'node:fs/promises'
import path from 'node:path'

import { failure, success, type UseCaseResult } from '../../shared/application/result'

import type { BrowserSelection, RenderMermaidPngFailure } from '../domain/mermaidPng'

function platformCandidates(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string[] {
  if (platform === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    ]
  }
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(
      (value): value is string => typeof value === 'string' && value.length > 0
    )
    return roots.flatMap((root) => [
      path.join(root, 'Google/Chrome/Application/chrome.exe'),
      path.join(root, 'Chromium/Application/chrome.exe'),
      path.join(root, 'Microsoft/Edge/Application/msedge.exe'),
      path.join(root, 'BraveSoftware/Brave-Browser/Application/brave.exe'),
    ])
  }
  return [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
    '/usr/bin/brave-browser',
  ]
}

function pathCandidates(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string[] {
  const executableNames =
    platform === 'win32'
      ? ['chrome.exe', 'chromium.exe', 'msedge.exe', 'brave.exe']
      : ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']
  return (env.PATH ?? '')
    .split(path.delimiter)
    .filter(Boolean)
    .flatMap((directory) => executableNames.map((name) => path.join(directory, name)))
}

async function executableFile(
  candidate: string,
  platform: NodeJS.Platform
): Promise<string | null> {
  try {
    const canonicalPath = await realpath(candidate)
    const fileStats = await stat(canonicalPath)
    if (!fileStats.isFile()) return null
    await access(canonicalPath, platform === 'win32' ? constants.F_OK : constants.X_OK)
    return canonicalPath
  } catch {
    return null
  }
}

export async function resolveBrowserExecutable({
  env,
  platform,
  selection,
}: {
  env: NodeJS.ProcessEnv
  platform: NodeJS.Platform
  selection: BrowserSelection
}): Promise<UseCaseResult<string, RenderMermaidPngFailure>> {
  if (selection.kind === 'explicit') {
    const executable = await executableFile(selection.filePath, platform)
    return executable
      ? success(executable)
      : failure({
          code: 'browser-not-found',
          message: `Chromium executable '${selection.filePath}' does not exist or is not executable.`,
        })
  }

  const configured = env.TYPOGRAPH_CHROMIUM_PATH
  const candidates = [
    ...(configured ? [configured] : []),
    ...platformCandidates(platform, env),
    ...pathCandidates(platform, env),
  ]
  for (const candidate of new Set(candidates)) {
    const executable = await executableFile(candidate, platform)
    if (executable) return success(executable)
  }

  return failure({
    code: 'browser-not-found',
    message:
      'Mermaid PNG rendering requires an installed Chromium-based browser. Install Chrome, Chromium, Edge, or Brave; set TYPOGRAPH_CHROMIUM_PATH; or pass --browser <path>.',
  })
}
