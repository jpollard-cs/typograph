import { readdirSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const workflowsDirectory = resolve(repositoryRoot, '.github/workflows')
const workflowFiles = readdirSync(workflowsDirectory)
  .filter((file) => /\.ya?ml$/i.test(file))
  .sort()

const failures = []
const remoteActionPattern = /^[^/\s]+\/[^@\s]+@([0-9a-f]{40})$/i
const dockerDigestPattern = /^docker:\/\/[^@\s]+@sha256:[0-9a-f]{64}$/i

for (const file of workflowFiles) {
  const filePath = resolve(workflowsDirectory, file)
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/)

  for (const [index, line] of lines.entries()) {
    const match = line.match(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/)
    if (!match) continue

    const action = match[1]
    const location = `${relative(repositoryRoot, filePath)}:${index + 1}`

    if (action.startsWith('./')) continue

    if (action.startsWith('docker://')) {
      if (!dockerDigestPattern.test(action)) {
        failures.push(`${location} must pin '${action}' to a sha256 digest`)
      }
      continue
    }

    if (!remoteActionPattern.test(action)) {
      failures.push(`${location} must pin '${action}' to a full 40-character commit SHA`)
      continue
    }

    if (!/#\s*\S/.test(line)) {
      failures.push(`${location} must retain a human-readable version comment for Dependabot`)
    }
  }
}

if (failures.length > 0) {
  console.error(
    `Workflow action pin check failed:\n${failures.map((failure) => `- ${failure}`).join('\n')}`
  )
  process.exitCode = 1
} else {
  console.log(`Verified immutable action pins in ${workflowFiles.length} workflows.`)
}
