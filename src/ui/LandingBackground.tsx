import React, { useEffect, useRef } from 'react'

export function LandingBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight

    // Configuration
    const particleCount = 60
    const connectionDistance = 150
    const mouseDistance = 200

    // State
    const particles: Particle[] = []
    const mouse = { x: 0, y: 0 }

    class Particle {
      x: number
      y: number
      vx: number
      vy: number
      size: number

      constructor() {
        this.x = Math.random() * width
        this.y = Math.random() * height
        this.vx = (Math.random() - 0.5) * 0.5
        this.vy = (Math.random() - 0.5) * 0.5
        this.size = Math.random() * 2 + 1
      }

      update() {
        this.x += this.vx
        this.y += this.vy

        // Bounce off edges
        if (this.x < 0 || this.x > width) this.vx *= -1
        if (this.y < 0 || this.y > height) this.vy *= -1
      }

      draw() {
        if (!ctx) return

        // Create a radial gradient for glow effect
        const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.size * 3)
        gradient.addColorStop(0, 'rgba(34, 197, 94, 0.8)')
        gradient.addColorStop(0.5, 'rgba(34, 197, 94, 0.3)')
        gradient.addColorStop(1, 'rgba(34, 197, 94, 0)')
        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.arc(this.x, this.y, this.size * 3, 0, Math.PI * 2)
        ctx.fill()

        // Draw the core particle
        ctx.fillStyle = 'rgba(74, 222, 128, 1)'
        ctx.beginPath()
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    function init() {
      particles.length = 0
      for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle())
      }
    }

    function animate() {
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)

      // Update and draw particles
      particles.forEach((p) => {
        p.update()
        p.draw()
      })

      // Draw connections
      connectParticles()

      requestAnimationFrame(animate)
    }

    function connectParticles() {
      if (!ctx) return

      for (let i = 0; i < particles.length; i++) {
        for (let j = i; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x
          const dy = particles[i].y - particles[j].y
          const distance = Math.hypot(dx, dy)

          if (distance < connectionDistance) {
            const opacity = 1 - distance / connectionDistance
            // Use a brighter green with glow
            ctx.strokeStyle = `rgba(34, 197, 94, ${opacity * 0.6})`
            ctx.lineWidth = 1
            ctx.shadowColor = 'rgba(34, 197, 94, 0.5)'
            ctx.shadowBlur = 10
            ctx.beginPath()
            ctx.moveTo(particles[i].x, particles[i].y)
            ctx.lineTo(particles[j].x, particles[j].y)
            ctx.stroke()
          }
        }

        // Connect to mouse
        const dx = particles[i].x - mouse.x
        const dy = particles[i].y - mouse.y
        const distance = Math.hypot(dx, dy)

        if (distance < mouseDistance) {
          const opacity = 1 - distance / mouseDistance
          ctx.strokeStyle = `rgba(34, 197, 94, ${opacity * 0.6})`
          ctx.lineWidth = 1
          ctx.shadowColor = 'rgba(34, 197, 94, 0.5)'
          ctx.shadowBlur = 10
          ctx.beginPath()
          ctx.moveTo(particles[i].x, particles[i].y)
          ctx.lineTo(mouse.x, mouse.y)
          ctx.stroke()
        }
      }

      // Reset shadow after drawing lines
      ctx.shadowBlur = 0
      ctx.shadowColor = 'transparent'
    }

    function handleResize() {
      width = window.innerWidth
      height = window.innerHeight
      canvas!.width = width
      canvas!.height = height
      init()
    }

    function handleMouseMove(e: MouseEvent) {
      mouse.x = e.clientX
      mouse.y = e.clientY
    }

    // Initialize
    handleResize()
    window.addEventListener('resize', handleResize)
    window.addEventListener('mousemove', handleMouseMove)
    animate()

    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('mousemove', handleMouseMove)
    }
  }, [])

  return (
    <div className="landing-background">
      <div className="mesh-gradient">
        <div className="blob blob-1"></div>
        <div className="blob blob-2"></div>
        <div className="blob blob-3"></div>
        <div className="blob blob-4"></div>
      </div>
      <canvas ref={canvasRef} className="constellation-canvas" />
    </div>
  )
}
