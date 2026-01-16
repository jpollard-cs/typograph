/* eslint-disable @typescript-eslint/ban-ts-comment */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useRef, useMemo, useState, useEffect } from 'react'
import * as THREE from 'three'

// ============================================
// CONSTANTS
// ============================================
const GRID_COLOR = new THREE.Color(0x14b8a6) // Teal - matches #14b8a6
const SCANLINE_COLOR = new THREE.Color(0x2dd4bf) // Bright teal
const WAVEFORM_COLOR = new THREE.Color(0x2dd4bf)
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
    // @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19
    <group ref={gridRef} position={[0, -2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
      <lineSegments geometry={gridGeometry} material={gridMaterial} />
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
    </group>
  )
}

// ============================================
// ANIMATED SCANLINE COMPONENT
// ============================================
function Scanline({ onScanlinePosition }: { onScanlinePosition: (z: number) => void }) {
  const lineRef = useRef<THREE.Line>(null)

  // Create a horizontal line that spans the grid width
  const lineGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    const vertices = new Float32Array([-GRID_SIZE / 2, 0, 0, GRID_SIZE / 2, 0, 0])
    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
    return geometry
  }, [])

  const lineMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: SCANLINE_COLOR,
      transparent: true,
      opacity: 1,
      linewidth: 2, // Note: linewidth > 1 only works on some systems
    })
  }, [])

  useFrame((state) => {
    if (!lineRef.current) return

    // Animate from front to back over 6 seconds, then reset
    const cycleTime = 6
    const t = (state.clock.elapsedTime % cycleTime) / cycleTime

    // Move from near camera to far
    const startZ = GRID_SIZE / 2 - 5
    const endZ = -GRID_SIZE / 2 + 10
    const currentZ = startZ + (endZ - startZ) * t

    lineRef.current.position.z = currentZ
    onScanlinePosition(currentZ)

    // Fade out as it goes into distance
    const opacity = 1 - Math.pow(t, 2) * 0.7
    ;(lineRef.current.material as THREE.LineBasicMaterial).opacity = opacity
  })

  return (
    // @ts-ignore - React Three Fiber JSX types
    <line ref={lineRef} geometry={lineGeometry} material={lineMaterial} position={[0, -1.99, 0]} />
  )
}

// ============================================
// WAVEFORM DETECTION EFFECT
// ============================================
function WaveformDetection({ scanlineZ, isActive }: { scanlineZ: number; isActive: boolean }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const [waveformData, setWaveformData] = useState<number[]>([])

  // Generate random waveform when activated
  useEffect(() => {
    if (isActive) {
      const numPoints = 64
      const newWaveform: number[] = []
      for (let i = 0; i < numPoints; i++) {
        // Create interesting waveform shape - combination of sine waves + noise
        const baseWave = Math.sin(i * 0.3) * 0.5
        const harmonic = Math.sin(i * 0.7) * 0.25
        const noise = (Math.random() - 0.5) * 0.3
        newWaveform.push(baseWave + harmonic + noise)
      }
      setWaveformData(newWaveform)
    }
  }, [isActive])

  // Create waveform geometry from data
  const waveformGeometry = useMemo(() => {
    if (waveformData.length === 0) return null

    const geometry = new THREE.BufferGeometry()
    const vertices: number[] = []

    const width = GRID_SIZE * 0.6
    const step = width / waveformData.length
    const startX = -width / 2

    for (let i = 0; i < waveformData.length - 1; i++) {
      // Current point
      vertices.push(startX + i * step, waveformData[i] * 2, 0)
      // Next point
      vertices.push(startX + (i + 1) * step, waveformData[i + 1] * 2, 0)
    }

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    return geometry
  }, [waveformData])

  const waveformMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: WAVEFORM_COLOR,
      transparent: true,
      opacity: 0.9,
    })
  }, [])

  useFrame((state) => {
    if (!meshRef.current || !isActive) return

    // Pulse/glow effect
    const pulse = Math.sin(state.clock.elapsedTime * 10) * 0.2 + 0.8
    ;(meshRef.current.material as THREE.LineBasicMaterial).opacity = pulse
  })

  if (!isActive || !waveformGeometry) return null

  return (
    // @ts-ignore - React Three Fiber JSX types
    <lineSegments
      ref={meshRef}
      geometry={waveformGeometry}
      material={waveformMaterial}
      position={[0, -1.95, scanlineZ]}
    />
  )
}

// ============================================
// FLOATING PARTICLES (replaces Canvas 2D constellation)
// ============================================
function FloatingParticles({ count = 100 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const { viewport } = useThree()

  // Generate random positions and velocities
  const particles = useMemo(() => {
    const temp = []
    for (let i = 0; i < count; i++) {
      temp.push({
        position: new THREE.Vector3(
          (Math.random() - 0.5) * viewport.width * 2,
          (Math.random() - 0.5) * viewport.height * 2,
          (Math.random() - 0.5) * 20 - 5
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.02,
          (Math.random() - 0.5) * 0.02,
          (Math.random() - 0.5) * 0.01
        ),
        scale: Math.random() * 0.5 + 0.2,
      })
    }
    return temp
  }, [count, viewport])

  const tempObject = useMemo(() => new THREE.Object3D(), [])

  useFrame(() => {
    if (!meshRef.current) return

    particles.forEach((particle, i) => {
      // Update position
      particle.position.add(particle.velocity)

      // Wrap around edges
      if (particle.position.x > viewport.width) particle.position.x = -viewport.width
      if (particle.position.x < -viewport.width) particle.position.x = viewport.width
      if (particle.position.y > viewport.height) particle.position.y = -viewport.height
      if (particle.position.y < -viewport.height) particle.position.y = viewport.height

      tempObject.position.copy(particle.position)
      tempObject.scale.setScalar(particle.scale)
      tempObject.updateMatrix()
      meshRef.current!.setMatrixAt(i, tempObject.matrix)
    })

    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    // @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
      <sphereGeometry args={[0.1, 8, 8]} />
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
      <meshBasicMaterial color={0x22c55e} transparent opacity={0.6} />
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
    </instancedMesh>
  )
}

// ============================================
// HORIZON GLOW (shader-based gradient)
// ============================================
function HorizonGlow() {
  const meshRef = useRef<THREE.Mesh>(null)

  return (
    // @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19
    <mesh ref={meshRef} position={[0, -2, -GRID_SIZE / 2 + 10]} rotation={[-Math.PI / 4, 0, 0]}>
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
      <planeGeometry args={[GRID_SIZE * 2, 20]} />
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
      <meshBasicMaterial color={0xa855f7} transparent opacity={0.3} side={THREE.DoubleSide} />
      {/* @ts-expect-error - React Three Fiber JSX types compatibility issue with React 19 */}
    </mesh>
  )
}

// ============================================
// SCENE CONTROLLER - manages waveform triggers
// ============================================
function SceneController() {
  const [scanlineZ, setScanlineZ] = useState(0)
  const [waveformActive, setWaveformActive] = useState(false)
  const lastTriggerTime = useRef(0)

  // Randomly trigger waveform every 8-15 seconds
  useFrame((state) => {
    const elapsed = state.clock.elapsedTime

    if (!waveformActive && elapsed - lastTriggerTime.current > 8 + Math.random() * 7) {
      setWaveformActive(true)
      lastTriggerTime.current = elapsed

      // Deactivate after 2 seconds
      setTimeout(() => setWaveformActive(false), 2000)
    }
  })

  return (
    <>
      <TronGrid />
      <Scanline onScanlinePosition={setScanlineZ} />
      <WaveformDetection scanlineZ={scanlineZ} isActive={waveformActive} />
      <HorizonGlow />
      <FloatingParticles count={80} />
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
          position: [0, 8, 25],
          fov: 60,
          near: 0.1,
          far: 200,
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
        <fog attach="fog" args={['#0a0a0f', 20, 80]} />
      </Canvas>
    </div>
  )
}
