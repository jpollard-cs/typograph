import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// IMPORTANT: base must match the repo name for GitHub Pages
const repo = process.env.VITE_typograph || 'typograph'

export default defineConfig({
  plugins: [react()],
  base: process.env.GITHUB_PAGES ? `/${repo}/` : '/',
})
