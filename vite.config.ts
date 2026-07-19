/// <reference types="vitest" />
import { resolve } from 'path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command: _command }) => ({
  plugins: [tailwindcss(), react()],
  base: './',
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: './src/test-setup.ts',
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**', '**/.pnpm-store/**'],
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        app: resolve(__dirname, 'index.html'),
        docs: resolve(__dirname, 'docs/index.html'),
        plugins: resolve(__dirname, 'plugins/index.html'),
      },
    },
  },
}))
