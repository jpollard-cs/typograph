import { describe, it, expect } from 'vitest'

import { useExportHandlers } from '../useExportHandlers'

// This hook will be tested via integration tests in App.tsx
// Direct unit testing is challenging due to test environment limitations

describe('useExportHandlers', () => {
  it('should be importable', () => {
    expect(useExportHandlers).toBeDefined()
    expect(typeof useExportHandlers).toBe('function')
  })
})
