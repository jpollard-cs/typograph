import { useState, useEffect, RefObject, useCallback } from 'react'

export function useOverflow(ref: RefObject<HTMLElement>, dependency: any) {
    const [isOverflowing, setIsOverflowing] = useState(false)

    const checkOverflow = useCallback(() => {
        if (ref.current) {
            const el = ref.current
            // Check both vertical and horizontal overflow
            const hasOverflow = el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth
            setIsOverflowing(hasOverflow)
        }
    }, [ref])

    useEffect(() => {
        // Initial check
        checkOverflow()
        
        // Check again after a short delay to allow content to render (e.g., Mermaid diagrams)
        const timeoutId = setTimeout(checkOverflow, 100)
        const timeoutId2 = setTimeout(checkOverflow, 500)
        
        // Use ResizeObserver for dynamic content changes
        let resizeObserver: ResizeObserver | null = null
        if (ref.current && typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(checkOverflow)
            resizeObserver.observe(ref.current)
        }
        
        // Also check on window resize
        window.addEventListener('resize', checkOverflow)
        
        return () => {
            clearTimeout(timeoutId)
            clearTimeout(timeoutId2)
            resizeObserver?.disconnect()
            window.removeEventListener('resize', checkOverflow)
        }
    }, [dependency, checkOverflow])

    return isOverflowing
}
