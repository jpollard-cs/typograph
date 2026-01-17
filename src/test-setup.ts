import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { vi } from 'vitest'

// Mock TronScene to avoid React Three Fiber incompatibility with React 19 in tests
vi.mock('./ui/TronScene', () => ({
  TronScene: () => null,
  useScanlinePosition: () => ({ z: 0, screenY: 0 }),
}))
