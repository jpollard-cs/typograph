import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const browserRoot = path.resolve(__dirname, 'src/cli/eject-browser')
const ejectRoot = path.resolve(__dirname, 'packages/cli/eject')
const templateFile = 'viewer-template.html'

function ejectTemplateManifest(): Plugin {
  return {
    name: 'typograph-cli-eject-template-manifest',
    closeBundle() {
      const files = readdirSync(ejectRoot).sort()
      if (files.length !== 1 || files[0] !== templateFile) {
        throw new Error(
          `CLI eject build must emit only ${templateFile}; received: ${files.join(', ')}`
        )
      }

      const templatePath = path.join(ejectRoot, templateFile)
      const body = readFileSync(templatePath)
      const text = body.toString('utf8')
      for (const placeholder of [
        '__TYPOGRAPH_DOCUMENT_JSON__',
        '__TYPOGRAPH_RUNTIME_VERSION__',
        '__TYPOGRAPH_SCHEMA_VERSION__',
        '__TYPOGRAPH_SOURCE_SHA256__',
      ]) {
        if (text.split(placeholder).length !== 2) {
          throw new Error(`CLI eject template must contain exactly one ${placeholder}`)
        }
      }
      if (/<(?:script|link)\b[^>]+(?:src|href)=["'](?:https?:)?\/\//i.test(text)) {
        throw new Error('CLI eject template references a remote runtime asset')
      }

      writeFileSync(
        path.join(ejectRoot, 'template-manifest.json'),
        `${JSON.stringify(
          {
            schemaVersion: 1,
            template: {
              bytes: statSync(templatePath).size,
              file: templateFile,
              sha256: createHash('sha256').update(body).digest('hex'),
            },
          },
          null,
          2
        )}\n`,
        'utf8'
      )
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [
    tailwindcss(),
    react(),
    viteSingleFile({ removeViteModuleLoader: true }),
    ejectTemplateManifest(),
  ],
  publicDir: false,
  resolve: {
    alias: [
      {
        find: '@mermaid-js/layout-elk',
        replacement: path.resolve(browserRoot, 'disabledMermaidElkLayout.ts'),
      },
      {
        find: /^\.\/elkLayout$/,
        replacement: path.resolve(browserRoot, 'disabledElkLayout.ts'),
      },
    ],
  },
  root: browserRoot,
  build: {
    emptyOutDir: true,
    minify: 'esbuild',
    outDir: ejectRoot,
    rollupOptions: {
      input: path.resolve(browserRoot, templateFile),
    },
    sourcemap: false,
    target: 'es2022',
  },
})
