/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Enable demo features including example plugins (e.g., Mermaid export)
   * Set to 'true' for GitHub Pages and demo builds
   */
  readonly VITE_ENABLE_DEMO_PLUGINS?: string
  /**
   * Seed typograph-main with the architecture demo by default.
   * URL `?demo=off` still forces empty/default behavior.
   */
  readonly VITE_ENABLE_DEMO_SEED?: string
}

// eslint-disable-next-line unused-imports/no-unused-vars
interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare global {
  interface Window {
    /**
     * Embedded diagram data for standalone HTML exports
     * When present, the app will seed localStorage with this data on first load
     */
    __EMBEDDED_DIAGRAM__?: import('./core/graphSchema').TGraphDoc | null
    __TYPOGRAPH_CLI_RUNTIME__?: {
      mode: 'editor' | 'viewer'
      persistDocument?: (document: import('./core/graphSchema').TGraphDoc) => void
    }
  }

  /**
   * Global constant defined at build time for export template
   * Will be replaced with actual diagram data when generating exports
   */

  var __EMBEDDED_DIAGRAM__: import('./core/graphSchema').TGraphDoc | null | undefined
}

export {}
