export interface CliIO {
  error(message: string): void
  output(message: string): void
  setExitCode(code: number): void
}

export const PROCESS_IO: CliIO = {
  error: (message) => console.error(message),
  output: (message) => console.log(message),
  setExitCode: (code) => {
    process.exitCode = code
  },
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
