import { useEffect, useRef, useState } from 'react'
import Stats from 'stats.js'

export function FPSMonitor() {
  const statsRef = useRef<Stats | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle on Alt+F (or Option+F on Mac)
      if (e.altKey && e.code === 'KeyF') {
        e.preventDefault()
        setIsVisible((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    if (!isVisible || !containerRef.current) return

    const stats = new Stats()
    stats.showPanel(0) // 0: fps, 1: ms, 2: mb, 3+: custom
    stats.dom.style.position = 'absolute'
    stats.dom.style.left = '0px'
    stats.dom.style.top = '0px'

    containerRef.current.appendChild(stats.dom)
    statsRef.current = stats

    let frameId: number

    const animate = () => {
      stats.begin()
      // monitored code goes here
      stats.end()
      frameId = requestAnimationFrame(animate)
    }

    frameId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(frameId)
      if (stats.dom && stats.dom.parentNode) {
        stats.dom.parentNode.removeChild(stats.dom)
      }
    }
  }, [isVisible])

  if (!isVisible) return null

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        top: 60,
        left: 10,
        zIndex: 9999,
        pointerEvents: 'none',
      }}
    />
  )
}
