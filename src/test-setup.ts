import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { vi } from 'vitest'
// Mock Prism setup to avoid loading all languages and plugins during tests
vi.mock('./ui/utils/prism-setup', () => ({
  default: {
    highlight: (code: string) => code,
    languages: {
      markdown: {},
      javascript: {},
      typescript: {},
      extend: () => ({}),
      insertBefore: () => {},
    },
  },
}))

// Mock TronScene to avoid React Three Fiber incompatibility with React 19 in tests
vi.mock('./ui/TronScene', () => ({
  TronScene: () => null,
  useScanlinePosition: () => ({ z: 0, screenY: 0 }),
}))
