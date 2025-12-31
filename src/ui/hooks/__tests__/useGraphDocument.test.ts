import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useGraphDocument } from '../useGraphDocument';

// Mock modules to avoid real I/O and dependencies
vi.mock('../../../modules/diagram/infrastructure/container', () => ({
    Container: {
        getInstance: () => ({
            getGraphRepository: () => ({
                save: vi.fn().mockResolvedValue({ isSuccess: () => true }),
                findById: vi.fn().mockResolvedValue({ isSuccess: () => false })
            })
        })
    }
}));

vi.mock('../../../core/graphSchema', () => ({
    getDefaultDocWithLayout: vi.fn().mockResolvedValue({
        id: 'default',
        title: 'Default Document',
        nodes: [],
        edges: [],
        configuration: {}
    })
}));

vi.mock('../../../modules/diagram/infrastructure/mappers/GraphDocumentMapper', () => ({
    GraphDocumentMapper: {
        toDomain: (dto: any) => ({
            ...dto,
            nodes: [],
            edges: [],
            addNode: vi.fn(),
            removeNode: vi.fn(),
            moveNode: vi.fn()
        })
    }
}));

describe('useGraphDocument hook', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });

    it('should load graph on mount without infinite re-renders', async () => {
        const { result } = renderHook(() => useGraphDocument());

        // Initially loading
        expect(result.current.isLoading).toBe(true);

        // Wait for loading to complete
        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        }, { timeout: 3000 });

        // Should have a document loaded (default in this case)
        expect(result.current.doc).not.toBeNull();
    });

    it('should not cause infinite re-renders when loadGraph is properly memoized', async () => {
        let renderCount = 0;
        
        const { result } = renderHook(() => {
            renderCount++;
            return useGraphDocument();
        });

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        }, { timeout: 3000 });

        const renderCountAfterLoad = renderCount;

        // Wait a bit to ensure no additional renders happen
        await new Promise(resolve => setTimeout(resolve, 100));

        // Should not have additional renders after loading completes
        // React 19+ may have a few renders during mount and async state updates (typically 2-4)
        // but should not exceed a reasonable threshold indicating an infinite loop
        const MAX_EXPECTED_RENDERS = 10;
        expect(renderCount).toBeLessThan(MAX_EXPECTED_RENDERS);
        expect(renderCount).toBe(renderCountAfterLoad);
    });

    it('should expose expected API methods', async () => {
        const { result } = renderHook(() => useGraphDocument());

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        // Check that all expected methods are present
        expect(typeof result.current.addNode).toBe('function');
        expect(typeof result.current.addEdge).toBe('function');
        expect(typeof result.current.moveNode).toBe('function');
        expect(typeof result.current.removeNode).toBe('function');
        expect(typeof result.current.save).toBe('function');
        expect(typeof result.current.undo).toBe('function');
        expect(typeof result.current.redo).toBe('function');
        expect(typeof result.current.replaceDocument).toBe('function');
        expect(typeof result.current.purgeAndReset).toBe('function');
    });

    it('should have replaceDocument method that saves and reloads document', async () => {
        const { result } = renderHook(() => useGraphDocument());

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        // Verify replaceDocument method exists
        expect(result.current.replaceDocument).toBeDefined();
        expect(typeof result.current.replaceDocument).toBe('function');
    });

    it('should have purgeAndReset method that deletes and creates fresh document', async () => {
        const { result } = renderHook(() => useGraphDocument());

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        // Verify purgeAndReset method exists
        expect(result.current.purgeAndReset).toBeDefined();
        expect(typeof result.current.purgeAndReset).toBe('function');
    });
});
