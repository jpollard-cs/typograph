import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { defineConfig, type Plugin } from 'vite'

import { createDocumentJsonSchema } from './src/core/document/jsonSchema'

const packageRoot = resolve(__dirname, 'packages/cli')

function cliPackageArtifacts(): Plugin {
  return {
    name: 'typograph-cli-package-artifacts',
    generateBundle(_options, bundle) {
      const entry = bundle['typograph.js']
      if (entry?.type === 'chunk') {
        entry.code = `#!/usr/bin/env node\n${entry.code.replace(/^#!.*\n/, '')}`
      }
    },
    closeBundle() {
      chmodSync(resolve(packageRoot, 'dist/typograph.js'), 0o755)
      const schemaDirectory = resolve(packageRoot, 'schema')
      mkdirSync(schemaDirectory, { recursive: true })
      writeFileSync(
        resolve(schemaDirectory, 'typograph-document.schema.json'),
        `${JSON.stringify(createDocumentJsonSchema(), null, 2)}\n`,
        'utf8'
      )
    },
  }
}

export default defineConfig({
  plugins: [cliPackageArtifacts()],
  publicDir: false,
  build: {
    emptyOutDir: true,
    minify: 'esbuild',
    outDir: resolve(packageRoot, 'dist'),
    rollupOptions: {
      input: {
        typograph: resolve(__dirname, 'src/cli/cli.ts'),
      },
      output: {
        entryFileNames: '[name].js',
      },
    },
    sourcemap: false,
    ssr: true,
    target: 'node20',
  },
  ssr: {
    noExternal: true,
  },
})
