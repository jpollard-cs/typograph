import * as path from 'node:path'

import { Command } from 'commander'

import {
  ClassifyDocumentMergeUseCase,
  CreateMergedDocumentUseCase,
  CreateMergeReviewReportUseCase,
  DiffDocumentsUseCase,
  FileSystemDocumentComparison,
  type DocumentComparisonFileFailure,
  type DocumentMergeClassification,
} from './documentComparison'
import { PROCESS_IO, errorMessage, type CliIO } from './io'
import { CORE_DOCUMENT_MERGE_POLICY } from '../modules/documentMerge'

import type {
  DiffDocumentResult,
  DocumentInputError,
  MergeDocumentResult,
  MergeNotice,
} from '../modules/documentMerge'

const SEMANTIC_DIFFERENCE_EXIT_CODE = 1
const COMMAND_FAILURE_EXIT_CODE = 2

interface DocumentComparisonCommandOptions {
  readonly cwd?: () => string
  readonly io?: CliIO
  readonly runtimeVersion: string
}

interface DiffCommandOptions {
  readonly check?: boolean
  readonly json?: boolean
}

interface MergeCommandOptions {
  readonly base: string
  readonly check?: boolean
  readonly json?: boolean
  readonly ours: string
  readonly output?: string
  readonly report?: string
  readonly theirs: string
}

type MergeExecutionMode =
  | { readonly kind: 'check' }
  | { readonly kind: 'invalid'; readonly message: string }
  | { readonly kind: 'write'; readonly outputPath: string }

function resolveFile(cwd: () => string, filename: string): string {
  return path.resolve(cwd(), filename)
}

function displayPointer(pointer: string): string {
  return pointer.length === 0 ? '<document root>' : pointer
}

function emitFileFailures({
  asJson,
  failures,
  io,
}: {
  readonly asJson: boolean
  readonly failures: readonly DocumentComparisonFileFailure[]
  readonly io: CliIO
}): void {
  if (asJson) {
    io.output(JSON.stringify({ errors: failures, status: 'failed' }, null, 2))
  } else {
    failures.forEach((failure) => io.error(`${failure.message} [${failure.code}]`))
  }
  io.setExitCode(COMMAND_FAILURE_EXIT_CODE)
}

function emitUnexpectedFailure({
  asJson,
  error,
  io,
}: {
  readonly asJson: boolean
  readonly error: unknown
  readonly io: CliIO
}): void {
  const failure = { code: 'unexpected-command-failure', message: errorMessage(error) }
  if (asJson) io.output(JSON.stringify({ errors: [failure], status: 'failed' }, null, 2))
  else io.error(`Command failed: ${failure.message}`)
  io.setExitCode(COMMAND_FAILURE_EXIT_CODE)
}

function emitInvalidOptions({
  asJson,
  io,
  message,
}: {
  readonly asJson: boolean
  readonly io: CliIO
  readonly message: string
}): void {
  const failure = { code: 'invalid-command-options', message }
  if (asJson) io.output(JSON.stringify({ errors: [failure], status: 'failed' }, null, 2))
  else io.error(`Invalid options: ${message}`)
  io.setExitCode(COMMAND_FAILURE_EXIT_CODE)
}

function emitInputErrors({
  asJson,
  errors,
  inputPaths,
  io,
  result,
}: {
  readonly asJson: boolean
  readonly errors: readonly DocumentInputError[]
  readonly inputPaths: Readonly<Record<string, string>>
  readonly io: CliIO
  readonly result: DiffDocumentResult | MergeDocumentResult
}): void {
  if (asJson) {
    io.output(JSON.stringify(result, null, 2))
  } else {
    errors.forEach((error) => {
      const inputPath = inputPaths[error.input]
      io.error(`${error.input}${inputPath ? ` (${inputPath})` : ''}: ${error.message}`)
      error.issues.forEach((issue) => io.error(`  ${displayPointer(issue.path)}: ${issue.message}`))
    })
  }
  io.setExitCode(COMMAND_FAILURE_EXIT_CODE)
}

function emitNotices(io: CliIO, notices: readonly MergeNotice[]): void {
  notices.forEach((notice) => io.output(`Notice: ${notice.message}`))
}

function emitDiffResult({
  asJson,
  check,
  io,
  result,
}: {
  readonly asJson: boolean
  readonly check: boolean
  readonly io: CliIO
  readonly result: Exclude<DiffDocumentResult, { status: 'rejected' }>
}): void {
  if (asJson) {
    io.output(JSON.stringify(result, null, 2))
  } else if (result.status === 'identical') {
    io.output('Documents are semantically identical')
  } else {
    io.output(`${result.changes.length} semantic change${result.changes.length === 1 ? '' : 's'}`)
    result.changes.forEach((change) =>
      io.output(`${change.kind.padEnd(7)} ${displayPointer(change.path)}`)
    )
  }

  if (check && result.status === 'different') io.setExitCode(SEMANTIC_DIFFERENCE_EXIT_CODE)
}

function printNeedsReview({
  io,
  reportPath,
  result,
}: {
  readonly io: CliIO
  readonly reportPath: string | undefined
  readonly result: Extract<MergeDocumentResult, { status: 'needs-review' }>
}): void {
  io.error(
    `Merge needs review: ${result.conflicts.length} conflict${result.conflicts.length === 1 ? '' : 's'}`
  )
  result.conflicts.forEach((conflict) =>
    io.error(`  [${conflict.kind}] ${displayPointer(conflict.path)}: ${conflict.message}`)
  )
  if (reportPath) io.output(`Wrote merge review report to ${reportPath}`)
  emitNotices(io, result.notices)
}

function emitNeedsReview({
  asJson,
  io,
  reportPath,
  result,
}: {
  readonly asJson: boolean
  readonly io: CliIO
  readonly reportPath: string | undefined
  readonly result: Extract<MergeDocumentResult, { status: 'needs-review' }>
}): void {
  if (asJson) {
    io.output(JSON.stringify(result, null, 2))
  } else {
    printNeedsReview({ io, reportPath, result })
  }
  io.setExitCode(SEMANTIC_DIFFERENCE_EXIT_CODE)
}

function withNeedsReviewResult(
  classification: DocumentMergeClassification,
  result: Extract<MergeDocumentResult, { status: 'needs-review' }>
): DocumentMergeClassification & { readonly result: typeof result } {
  return { ...classification, result }
}

function mergeExecutionMode(options: MergeCommandOptions): MergeExecutionMode {
  if (options.check === true) {
    return options.output
      ? { kind: 'invalid', message: '--check and --output are separate use cases; choose one' }
      : { kind: 'check' }
  }
  return options.output
    ? { kind: 'write', outputPath: options.output }
    : {
        kind: 'invalid',
        message: 'Provide --output, or use --check to classify without writing',
      }
}

export function registerDocumentComparisonCommands(
  program: Command,
  options: DocumentComparisonCommandOptions
): void {
  const cwd = options.cwd ?? (() => process.cwd())
  const io = options.io ?? PROCESS_IO
  const files = new FileSystemDocumentComparison()
  const diffDocuments = new DiffDocumentsUseCase({
    policy: CORE_DOCUMENT_MERGE_POLICY,
    reader: files,
  })
  const classifyMerge = new ClassifyDocumentMergeUseCase({
    policy: CORE_DOCUMENT_MERGE_POLICY,
    reader: files,
  })
  const createMergedDocument = new CreateMergedDocumentUseCase(files)
  const createMergeReviewReport = new CreateMergeReviewReportUseCase({
    artifacts: files,
    runtimeVersion: options.runtimeVersion,
  })

  program
    .command('diff <before> <after>')
    .description('Compare canonical Typograph documents by semantic identity')
    .option('--check', 'Exit 1 when the documents differ')
    .option('--json', 'Print the typed result as JSON')
    .action(async (before: string, after: string, commandOptions: DiffCommandOptions) => {
      const asJson = commandOptions.json === true
      try {
        const classification = await diffDocuments.execute({
          afterPath: resolveFile(cwd, after),
          beforePath: resolveFile(cwd, before),
        })
        if (!classification.ok) {
          emitFileFailures({ asJson, failures: classification.error, io })
          return
        }

        const { result } = classification.value
        if (result.status === 'rejected') {
          emitInputErrors({
            asJson,
            errors: result.errors,
            inputPaths: {
              after: classification.value.inputs.after.filePath,
              before: classification.value.inputs.before.filePath,
            },
            io,
            result,
          })
          return
        }
        emitDiffResult({ asJson, check: commandOptions.check === true, io, result })
      } catch (error) {
        emitUnexpectedFailure({ asJson, error, io })
      }
    })

  program
    .command('merge')
    .description('Perform a deterministic three-way Typograph document merge')
    .requiredOption('--base <file>', 'Common ancestor document')
    .requiredOption('--ours <file>', 'Current branch document')
    .requiredOption('--theirs <file>', 'Incoming branch document')
    .option('-o, --output <file>', 'Create the automatically merged document')
    .option('--report <file>', 'Create a data-only report when review is required')
    .option('--check', 'Classify without writing a merged document')
    .option('--json', 'Print the typed result as JSON')
    .action(async (commandOptions: MergeCommandOptions) => {
      const asJson = commandOptions.json === true
      const mode = mergeExecutionMode(commandOptions)
      if (mode.kind === 'invalid') {
        emitInvalidOptions({ asJson, io, message: mode.message })
        return
      }

      try {
        const classification = await classifyMerge.execute({
          basePath: resolveFile(cwd, commandOptions.base),
          oursPath: resolveFile(cwd, commandOptions.ours),
          theirsPath: resolveFile(cwd, commandOptions.theirs),
        })
        if (!classification.ok) {
          emitFileFailures({ asJson, failures: classification.error, io })
          return
        }

        const { result } = classification.value
        if (result.status === 'rejected') {
          emitInputErrors({
            asJson,
            errors: result.errors,
            inputPaths: {
              base: classification.value.inputs.base.filePath,
              ours: classification.value.inputs.ours.filePath,
              theirs: classification.value.inputs.theirs.filePath,
            },
            io,
            result,
          })
          return
        }

        if (result.status === 'needs-review') {
          let reportPath: string | undefined
          if (commandOptions.report) {
            const created = await createMergeReviewReport.execute({
              classification: withNeedsReviewResult(classification.value, result),
              reportPath: resolveFile(cwd, commandOptions.report),
            })
            if (!created.ok) {
              if (!asJson) printNeedsReview({ io, reportPath: undefined, result })
              emitFileFailures({ asJson, failures: [created.error], io })
              return
            }
            reportPath = created.value.filePath
          }
          emitNeedsReview({ asJson, io, reportPath, result })
          return
        }

        let outputPath: string | undefined
        if (mode.kind === 'write') {
          const created = await createMergedDocument.execute({
            document: result.document,
            outputPath: resolveFile(cwd, mode.outputPath),
          })
          if (!created.ok) {
            emitFileFailures({ asJson, failures: [created.error], io })
            return
          }
          outputPath = created.value.filePath
        }

        if (asJson) {
          io.output(JSON.stringify(result, null, 2))
        } else {
          io.output(
            outputPath
              ? `Wrote automatically merged document to ${outputPath}`
              : 'Merge can be completed automatically'
          )
          if (commandOptions.report) {
            io.output('No review report was created because the merge has no conflicts')
          }
          emitNotices(io, result.notices)
        }
      } catch (error) {
        emitUnexpectedFailure({ asJson, error, io })
      }
    })
}
