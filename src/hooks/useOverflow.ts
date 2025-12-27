import { useState, useEffect, RefObject } from 'react'

export function useOverflow(ref: RefObject<HTMLElement>, dependency: any) {
    const [isOverflowing, setIsOverflowing] = useState(false)

    useEffect(() => {
        if (ref.current) {
            const el = ref.current
            setIsOverflowing(el.scrollHeight > el.clientHeight)
        }
    }, [dependency, ref])

    return isOverflowing
}
