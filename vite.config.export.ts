/// <reference types="vitest" />
import { resolve } from 'path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Vite config for building the export template
 * This creates a single standalone HTML file with all assets inlined
 */
export default defineConfig({
  plugins: [tailwindcss(), react(), viteSingleFile()],
  base: './',
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist-export-template',
    emptyOutDir: true,
    target: 'esnext',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'export-template.html'),
      },
    },
  },
  define: {
    // Placeholder that will be replaced with actual diagram data
    __EMBEDDED_DIAGRAM__: 'null',
  },
})
