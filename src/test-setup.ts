import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { vi } from 'vitest'

// Mock Three.js dependencies to avoid runtime errors in environment
vi.mock('@react-three/fiber', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-return
  Canvas: ({ children }: { children: any }) => children,
  useFrame: vi.fn(),
  useThree: () => ({
    camera: { position: { x: 0, y: 0, z: 0 } },
    gl: { domElement: document.createElement('canvas') },
    size: { width: 100, height: 100 },
    viewport: { width: 100, height: 100 },
  }),
}))

// Mock TronScene to avoid React Three Fiber incompatibility with React 19 in tests
vi.mock('./ui/TronScene', () => ({
  TronScene: () => null,
  useScanlinePosition: () => ({ z: 0, screenY: 0 }),
}))
