import { spawn } from 'node:child_process'

export async function launchBrowser(url: string): Promise<void> {
  const command =
    process.platform === 'darwin'
      ? { executable: '/usr/bin/open', args: [url] }
      : process.platform === 'win32'
        ? { executable: 'cmd.exe', args: ['/d', '/s', '/c', 'start', '', url] }
        : { executable: 'xdg-open', args: [url] }

  await new Promise<void>((resolve, reject) => {
    const child = spawn(command.executable, command.args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}
