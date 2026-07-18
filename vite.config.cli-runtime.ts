import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const browserRoot = path.resolve(__dirname, 'src/cli/browser')
const runtimeRoot = path.resolve(__dirname, 'packages/cli/runtime')

function listFiles(directory: string, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    return entry.isDirectory()
      ? listFiles(path.join(directory, entry.name), relativePath)
      : [relativePath]
  })
}

function runtimeAssetManifest(): Plugin {
  return {
    name: 'typograph-cli-runtime-manifest',
    closeBundle() {
      const files = listFiles(runtimeRoot)
        .filter((fileName) => fileName !== 'asset-manifest.json')
        .sort()
      const manifest = {
        schemaVersion: 1,
        files: Object.fromEntries(
          files.map((fileName) => {
            const filePath = path.join(runtimeRoot, fileName)
            const body = readFileSync(filePath)
            return [
              fileName,
              {
                bytes: statSync(filePath).size,
                sha256: createHash('sha256').update(body).digest('hex'),
              },
            ]
          })
        ),
      }
      writeFileSync(
        path.join(runtimeRoot, 'asset-manifest.json'),
        `${JSON.stringify(manifest, null, 2)}\n`,
        'utf8'
      )
    },
  }
}

export default defineConfig({
  base: '/',
  plugins: [tailwindcss(), react(), runtimeAssetManifest()],
  publicDir: false,
  resolve: {
    alias: {
      '../TronAudioControls': path.resolve(browserRoot, 'disabledTronAudioControls.tsx'),
    },
  },
  root: browserRoot,
  build: {
    emptyOutDir: true,
    manifest: false,
    minify: 'esbuild',
    outDir: runtimeRoot,
    rollupOptions: {
      input: {
        editor: path.resolve(browserRoot, 'editor.html'),
        mermaidRenderer: path.resolve(browserRoot, 'mermaid-renderer.html'),
        viewer: path.resolve(browserRoot, 'viewer.html'),
      },
      output: {
        assetFileNames: 'assets/[name]-[hash][extname]',
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
    sourcemap: false,
    target: 'es2022',
  },
})
