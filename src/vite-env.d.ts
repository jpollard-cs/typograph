/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Enable demo features including example plugins (e.g., Mermaid export)
   * Set to 'true' for GitHub Pages and demo builds
   */
  readonly VITE_ENABLE_DEMO_PLUGINS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
