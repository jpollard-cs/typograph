/* eslint-disable @typescript-eslint/ban-ts-comment */
import { Canvas, useFrame } from '@react-three/fiber'
import { useRef, useMemo, useState, useEffect } from 'react'
import * as THREE from 'three'

// ============================================
// CONSTANTS
// ============================================
const GRID_COLOR = new THREE.Color(0x14b8a6) // Teal - matches #14b8a6
const SCANLINE_COLOR = new THREE.Color(0x2dd4bf) // Bright teal
const GRID_SIZE = 100
const GRID_DIVISIONS = 50

// ============================================
// TRON GRID COMPONENT
// ============================================
function TronGrid() {
  const gridRef = useRef<THREE.Group>(null)

  // Create grid lines using LineSegments for better performance
  const gridGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    const vertices: number[] = []

    const size = GRID_SIZE
    const divisions = GRID_DIVISIONS
    const step = size / divisions
    const halfSize = size / 2

    // Horizontal lines (going into distance)
    for (let i = 0; i <= divisions; i++) {
      const x = -halfSize + i * step
      vertices.push(x, 0, -halfSize)
      vertices.push(x, 0, halfSize)
    }

    // Vertical lines (left to right)
    for (let i = 0; i <= divisions; i++) {
      const z = -halfSize + i * step
      vertices.push(-halfSize, 0, z)
      vertices.push(halfSize, 0, z)
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    return geometry
  }, [])

  const gridMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: GRID_COLOR,
      transparent: true,
      opacity: 0.6,
    })
  }, [])

  return (
    <group ref={gridRef} position={[0, -8, -20]} rotation={[-Math.PI / 2.5, 0, 0]}>
      <lineSegments geometry={gridGeometry} material={gridMaterial} />
    </group>
  )
}

// ============================================
// ANIMATED SCANLINE COMPONENT
// ============================================
function Scanline({
  onScanlinePosition,
  waveformActive,
}: {
  onScanlinePosition?: (z: number) => void
  waveformActive: boolean
}) {
  const lineRef = useRef<THREE.Line>(null)
  const [waveformData, setWaveformData] = useState<number[]>([])

  // Number of points along the scanline
  const NUM_POINTS = 128

  // Generate random waveform when activated
  useEffect(() => {
    if (waveformActive) {
      const newWaveform: number[] = []
      // Random frequency and phase for variety
      const freq1 = 0.1 + Math.random() * 0.2
      const freq2 = 0.3 + Math.random() * 0.3
      const phase = Math.random() * Math.PI * 2

      for (let i = 0; i < NUM_POINTS; i++) {
        const t = i / NUM_POINTS
        const baseWave = Math.sin(t * Math.PI * 8 * freq1 + phase) * 0.8
        const harmonic = Math.sin(t * Math.PI * 16 * freq2) * 0.3
        const noise = (Math.random() - 0.5) * 0.2
        newWaveform.push(baseWave + harmonic + noise)
      }
      setWaveformData(newWaveform)
    } else {
      // Clear waveform when deactivated - line becomes straight
      setWaveformData([])
    }
  }, [waveformActive])

  // Create/update line geometry
  const lineGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    const vertices = new Float32Array(NUM_POINTS * 3)

    const width = GRID_SIZE
    const step = width / (NUM_POINTS - 1)
    const startX = -width / 2

    for (let i = 0; i < NUM_POINTS; i++) {
      vertices[i * 3] = startX + i * step // x
      vertices[i * 3 + 1] = 0 // y (will be modified for waveform)
      vertices[i * 3 + 2] = 0 // z
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
    return geometry
  }, [])

  // Update geometry when waveform changes
  useEffect(() => {
    if (!lineGeometry) return

    const positions = lineGeometry.attributes.position.array as Float32Array

    for (let i = 0; i < NUM_POINTS; i++) {
      // Y position: 0 if no waveform, otherwise use waveform data
      positions[i * 3 + 1] = waveformData.length > 0 ? waveformData[i] : 0
    }

    lineGeometry.attributes.position.needsUpdate = true
  }, [waveformData, lineGeometry])

  const lineMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: SCANLINE_COLOR,
      transparent: true,
      opacity: 1,
      linewidth: 2,
    })
  }, [])

  useFrame((state) => {
    if (!lineRef.current) return

    // Animate from front to back over 8 seconds
    const cycleTime = 8
    const t = (state.clock.elapsedTime % cycleTime) / cycleTime

    // Move from near camera to far (toward horizon)
    const startZ = 30 // Near camera
    const endZ = -60 // Far into distance (toward horizon)
    const currentZ = startZ + (endZ - startZ) * t

    lineRef.current.position.z = currentZ
    onScanlinePosition?.(currentZ)

    // Fade out as it goes into distance
    const opacity = 1 - Math.pow(t, 1.5) * 0.8
    ;(lineRef.current.material as THREE.LineBasicMaterial).opacity = opacity

    // Pulse effect when waveform is active
    if (waveformActive) {
      const pulse = Math.sin(state.clock.elapsedTime * 15) * 0.15 + 0.85
      ;(lineRef.current.material as THREE.LineBasicMaterial).opacity = opacity * pulse
    }
  })

  // Create the Line object
  const lineObject = useMemo(() => {
    const line = new THREE.Line(lineGeometry, lineMaterial)
    // Position slightly above grid (y=-7.9) to prevent z-fighting, match grid's z-offset (-8)
    line.position.set(0, -7.9, 0)
    // Match grid rotation for proper alignment on tilted plane
    line.rotation.set(-Math.PI / 2.5, 0, 0)
    return line
  }, [lineGeometry, lineMaterial])

  return <primitive ref={lineRef} object={lineObject} />
}

// ============================================
// PARTICLE CONNECTIONS (CONSTELLATION EFFECT)
// ============================================
function ParticleConnections({
  particles,
  connectionDistance = 3,
}: {
  particles: Array<{ position: THREE.Vector3 }>
  connectionDistance?: number
}) {
  const linesRef = useRef<THREE.LineSegments>(null)

  const { geometry, material } = useMemo(() => {
    // Pre-allocate for maximum possible connections
    // Using particles.length * 10 as a practical upper bound estimate
    // (actual max is n*(n-1)/2, but most particles won't be within connection distance)
    const maxConnections = particles.length * 10
    const positions = new Float32Array(maxConnections * 6) // 2 points per line, 3 coords each
    const colors = new Float32Array(maxConnections * 6) // RGB for each vertex

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setDrawRange(0, 0) // Start with nothing drawn

    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.5,
    })

    return { geometry: geo, material: mat }
  }, [particles.length])

  useFrame(() => {
    if (!linesRef.current) return

    const positions = geometry.attributes.position.array as Float32Array
    const colors = geometry.attributes.color.array as Float32Array
    let lineIndex = 0

    // Check all particle pairs for connections
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dist = particles[i].position.distanceTo(particles[j].position)

        if (dist < connectionDistance) {
          const opacity = 1 - dist / connectionDistance

          // First vertex
          positions[lineIndex * 6 + 0] = particles[i].position.x
          positions[lineIndex * 6 + 1] = particles[i].position.y
          positions[lineIndex * 6 + 2] = particles[i].position.z

          // Second vertex
          positions[lineIndex * 6 + 3] = particles[j].position.x
          positions[lineIndex * 6 + 4] = particles[j].position.y
          positions[lineIndex * 6 + 5] = particles[j].position.z

          // Color (green, fading with distance)
          const green = 0.77 * opacity // #22c55e green channel
          colors[lineIndex * 6 + 0] = 0.13 * opacity // R
          colors[lineIndex * 6 + 1] = green // G
          colors[lineIndex * 6 + 2] = 0.37 * opacity // B
          colors[lineIndex * 6 + 3] = 0.13 * opacity
          colors[lineIndex * 6 + 4] = green
          colors[lineIndex * 6 + 5] = 0.37 * opacity

          lineIndex++
        }
      }
    }

    geometry.setDrawRange(0, lineIndex * 2) // 2 vertices per line
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.color.needsUpdate = true
  })

  return <lineSegments ref={linesRef} geometry={geometry} material={material} />
}

// ============================================
// FLOATING PARTICLES (replaces Canvas 2D constellation)
// ============================================
function FloatingParticles({ count = 80 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)

  // Generate random positions and velocities - store in ref so connections can access
  const particlesRef = useRef<
    Array<{
      position: THREE.Vector3
      velocity: THREE.Vector3
      scale: number
    }>
  >([])

  // Initialize particles
  useMemo(() => {
    particlesRef.current = []
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        position: new THREE.Vector3(
          (Math.random() - 0.5) * 40,
          (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 30 - 10
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.03,
          (Math.random() - 0.5) * 0.03,
          (Math.random() - 0.5) * 0.02
        ),
        scale: Math.random() * 0.4 + 0.15,
      })
    }
  }, [count])

  const tempObject = useMemo(() => new THREE.Object3D(), [])

  useFrame(() => {
    if (!meshRef.current) return

    particlesRef.current.forEach((particle, i) => {
      // Update position
      particle.position.add(particle.velocity)

      // Wrap around edges
      if (particle.position.x > 20) particle.position.x = -20
      if (particle.position.x < -20) particle.position.x = 20
      if (particle.position.y > 15) particle.position.y = -15
      if (particle.position.y < -15) particle.position.y = 15
      if (particle.position.z > 5) particle.position.z = -35
      if (particle.position.z < -35) particle.position.z = 5

      tempObject.position.copy(particle.position)
      tempObject.scale.setScalar(particle.scale)
      tempObject.updateMatrix()
      meshRef.current!.setMatrixAt(i, tempObject.matrix)
    })

    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial color={0x4ade80} transparent opacity={0.8} />
      </instancedMesh>
      <ParticleConnections particles={particlesRef.current} connectionDistance={4} />
    </>
  )
}

// ============================================
// HORIZON GLOW (shader-based gradient)
// ============================================
function HorizonGlow() {
  return (
    <mesh position={[0, -6, -70]} rotation={[-Math.PI / 3, 0, 0]}>
      <planeGeometry args={[GRID_SIZE * 3, 30]} />
      <meshBasicMaterial color={0xa855f7} transparent opacity={0.25} side={THREE.DoubleSide} />
    </mesh>
  )
}

// ============================================
// SCENE CONTROLLER - manages waveform triggers
// ============================================
function SceneController() {
  const [waveformActive, setWaveformActive] = useState(false)
  const lastTriggerTime = useRef(0)

  // Randomly trigger waveform every 10-18 seconds
  useFrame((state) => {
    const elapsed = state.clock.elapsedTime

    if (!waveformActive && elapsed - lastTriggerTime.current > 10 + Math.random() * 8) {
      setWaveformActive(true)
      lastTriggerTime.current = elapsed

      // Deactivate after 2.5 seconds
      setTimeout(() => setWaveformActive(false), 2500)
    }
  })

  return (
    <>
      <TronGrid />
      <Scanline waveformActive={waveformActive} />
      <HorizonGlow />
      <FloatingParticles count={60} />
    </>
  )
}

// ============================================
// MAIN CANVAS EXPORT
// ============================================
export function TronScene() {
  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    >
      <Canvas
        camera={{
          position: [0, 12, 35], // Higher up and further back
          fov: 50, // Narrower FOV for less distortion
          near: 0.1,
          far: 300,
        }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        style={{ background: 'transparent' }}
      >
        {/* Ambient lighting */}
        {/* @ts-ignore - React Three Fiber JSX types */}
        <ambientLight intensity={0.5} />

        {/* Scene content */}
        <SceneController />

        {/* Fog for depth */}
        {/* @ts-ignore - React Three Fiber JSX types */}
        <fog attach="fog" args={['#0a0a0f', 30, 120]} />
      </Canvas>
    </div>
  )
}
