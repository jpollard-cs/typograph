/* eslint-disable @typescript-eslint/ban-ts-comment */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useRef, useMemo, useState, useEffect, createContext, useContext } from 'react'
import * as THREE from 'three'

import { TRON_THREE_COLORS, TRON_MODE_THREE_COLORS, type TronColorMode } from './styles/tron-colors'

// ============================================
// SCANLINE CONTEXT - exposes scanline position to React components
// ============================================
export interface ScanlinePosition {
  z: number
  screenY: number
}

const ScanlineContext = createContext<ScanlinePosition>({ z: 0, screenY: 0 })

export function useScanlinePosition() {
  return useContext(ScanlineContext)
}

// ============================================
// CONSTANTS
// ============================================
const GRID_SIZE = 400
const GRID_DIVISIONS = 100
const AMPLITUDE_SCALE = GRID_SIZE / 100 // Scale waveform amplitude with grid size

// ============================================
// NOISE FUNCTIONS FOR ORGANIC WAVEFORMS
// ============================================
// Simple 1D noise function
function noise1D(x: number): number {
  const xi = Math.floor(x)
  const xf = x - xi
  // Smoothstep interpolation
  const u = xf * xf * (3 - 2 * xf)
  // Pseudo-random values at integer points
  const a = (Math.sin(xi * 127.1) * 43758.5453) % 1
  const b = (Math.sin((xi + 1) * 127.1) * 43758.5453) % 1
  return a + u * (b - a)
}

// Fractal Brownian Motion - multiple octaves of noise
function fbm(x: number, octaves: number = 4): number {
  let value = 0
  let amplitude = 1
  let frequency = 1
  let maxValue = 0

  for (let i = 0; i < octaves; i++) {
    value += amplitude * (noise1D(x * frequency) - 0.5)
    maxValue += amplitude
    amplitude *= 0.5 // Each octave has half the amplitude
    frequency *= 2.0 // Each octave has double the frequency
  }

  return value / maxValue
}

// ============================================
// TRON GRID COMPONENT
// ============================================
function TronGrid({ colorMode = 'safe' }: { colorMode?: TronColorMode }) {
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
      color: TRON_MODE_THREE_COLORS[colorMode].secondary,
      transparent: true,
      opacity: 0.6,
    })
  }, [colorMode])

  return (
    <group ref={gridRef} position={[0, 0, -100]}>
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
  frequencyData,
  colorMode = 'safe',
}: {
  onScanlinePosition?: (z: number) => void
  waveformActive: boolean
  frequencyData?: Uint8Array | null
  colorMode?: TronColorMode
}) {
  const lineRef = useRef<THREE.Line>(null)

  // Number of points along the scanline
  const NUM_POINTS = 128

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

  const lineMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: TRON_MODE_THREE_COLORS[colorMode].glow,
      transparent: true,
      opacity: 1,
      linewidth: 2,
    })
  }, [colorMode])

  useFrame((state) => {
    if (!lineRef.current) return

    // Animate from front to back over 8 seconds
    const cycleTime = 8
    const t = (state.clock.elapsedTime % cycleTime) / cycleTime

    // Move from near (close to camera) to far (toward horizon)
    const startZ = 50 // Near camera
    const endZ = -150 // Far into distance (toward horizon)
    const currentZ = startZ + (endZ - startZ) * t

    lineRef.current.position.z = currentZ
    onScanlinePosition?.(currentZ)

    // Fade out as it goes into distance
    const opacity = 1 - Math.pow(t, 1.5) * 0.8
    ;(lineRef.current.material as THREE.LineBasicMaterial).opacity = opacity

    // Update waveform animation in real-time
    const positions = lineGeometry.attributes.position.array as Float32Array

    // If we have frequency data from audio, use it
    if (frequencyData && frequencyData.length > 0) {
      const binCount = frequencyData.length

      for (let i = 0; i < NUM_POINTS; i++) {
        // Map vertex index to frequency bin with interpolation for smooth mapping
        const exactBinIndex = (i / NUM_POINTS) * binCount
        const binIndex = Math.floor(exactBinIndex)
        const nextBinIndex = Math.min(binIndex + 1, binCount - 1)
        const t = exactBinIndex - binIndex // Interpolation factor

        // Interpolate between adjacent frequency bins for smoother visualization
        const freq1 = frequencyData[binIndex] / 255
        const freq2 = frequencyData[nextBinIndex] / 255
        const interpolatedFreq = freq1 + (freq2 - freq1) * t

        // Apply amplitude scaling
        const amplitude = interpolatedFreq * AMPLITUDE_SCALE

        // Smooth with previous frame to prevent jitter
        const currentY = positions[i * 3 + 1]
        positions[i * 3 + 1] = currentY + (amplitude - currentY) * 0.3
      }
    } else if (waveformActive) {
      // Fall back to fractal noise when no audio
      const time = state.clock.elapsedTime
      for (let i = 0; i < NUM_POINTS; i++) {
        const t = i / NUM_POINTS

        // Fractal noise creates organic, complex patterns at multiple scales
        const fractalWave = fbm(t * 8 + time * 0.5, 5) * 3.0 * AMPLITUDE_SCALE

        // Add a smooth sine wave base for structure
        const baseWave = Math.sin(t * Math.PI * 4 + time * 1.5) * 1.0 * AMPLITUDE_SCALE

        // Combine for rich, organic waveform
        positions[i * 3 + 1] = fractalWave + baseWave
      }

      // Pulse effect when waveform is active
      const pulse = Math.sin(state.clock.elapsedTime * 15) * 0.15 + 0.85
      ;(lineRef.current.material as THREE.LineBasicMaterial).opacity = opacity * pulse
    } else {
      // Straight line - reset all Y positions to 0
      for (let i = 0; i < NUM_POINTS; i++) {
        positions[i * 3 + 1] = 0
      }
    }

    lineGeometry.attributes.position.needsUpdate = true
  })

  // Create the Line object
  const lineObject = useMemo(() => {
    const line = new THREE.Line(lineGeometry, lineMaterial)
    // Position slightly above grid to prevent z-fighting
    line.position.set(0, 0.1, 0)
    // No rotation - grid is already flat on XZ plane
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
          (Math.random() - 0.5) * 60, // Wider X range
          Math.random() * 40 + 5, // Higher Y range (above grid)
          (Math.random() - 0.5) * 60 - 10 // Wider Z range
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.03,
          (Math.random() - 0.5) * 0.02,
          (Math.random() - 0.5) * 0.03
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
      if (particle.position.x > 30) particle.position.x = -30
      if (particle.position.x < -30) particle.position.x = 30
      if (particle.position.y > 45) particle.position.y = 5
      if (particle.position.y < 5) particle.position.y = 45
      if (particle.position.z > 20) particle.position.z = -40
      if (particle.position.z < -40) particle.position.z = 20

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
      <ParticleConnections particles={particlesRef.current} connectionDistance={6} />
    </>
  )
}

// ============================================
// PARALLAX CONTROLLER - responds to page scroll
// ============================================
function ParallaxController() {
  const { camera } = useThree()
  const scrollY = useRef(0)
  const targetY = useRef(25)
  const targetZ = useRef(15)

  useEffect(() => {
    const handleScroll = () => {
      scrollY.current = window.scrollY
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useFrame(() => {
    // Calculate scroll-based offset (capped to prevent extreme values)
    const scrollFactor = Math.min(scrollY.current * 0.01, 10)

    // Target positions based on scroll
    targetY.current = 25 + scrollFactor * 4 // Rise up as user scrolls
    targetZ.current = 15 + scrollFactor * 6 // Move back as user scrolls

    // Lerp for smooth motion (don't jump instantly)
    camera.position.y += (targetY.current - camera.position.y) * 0.05
    camera.position.z += (targetZ.current - camera.position.z) * 0.05

    // Adjust look-at to keep focus on horizon
    const lookAtZ = -50 - scrollFactor * 8
    camera.lookAt(0, -5, lookAtZ)
  })

  return null
}

// ============================================
// LIGHT BAND OVERLAY - Tron Portal/Plateau Lighting
// Semi-transparent sweeping light bands across the grid
// ============================================
function LightBand() {
  const meshRef = useRef<THREE.Mesh>(null)

  // Animated sweep across the grid
  useFrame((state) => {
    if (!meshRef.current) return

    // Sweep across the grid slowly
    const time = state.clock.elapsedTime
    const sweepCycle = 12 // seconds per full sweep
    const progress = (time % sweepCycle) / sweepCycle

    // Move from left to right across the grid
    const startX = -GRID_SIZE / 2 - 50
    const endX = GRID_SIZE / 2 + 50
    const currentX = startX + (endX - startX) * progress

    meshRef.current.position.x = currentX

    // Fade in/out at edges
    const material = meshRef.current.material as THREE.MeshBasicMaterial
    const edgeFade = Math.sin(progress * Math.PI)
    material.opacity = edgeFade * 0.15
  })

  const bandMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: TRON_THREE_COLORS.blue,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
    })
  }, [])

  return (
    <mesh ref={meshRef} position={[0, 0.2, -100]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[80, GRID_SIZE]} />
      <primitive object={bandMaterial} attach="material" />
    </mesh>
  )
}

// ============================================
// HORIZON GLOW - using a gradient that fades to transparent
// ============================================
function HorizonGlow({ colorMode: _colorMode = 'safe' }: { colorMode?: TronColorMode }) {
  // Create a custom shader material for smooth gradient
  const gradientMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        color1: { value: TRON_THREE_COLORS.purple }, // Purple
        color2: { value: TRON_THREE_COLORS.blueDark }, // Deep blue
        opacity: { value: 0.5 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 color1;
        uniform vec3 color2;
        uniform float opacity;
        varying vec2 vUv;
        void main() {
          // Gradient from bottom (visible) to top (transparent)
          float alpha = (1.0 - vUv.y) * opacity;
          // Also fade at the horizontal edges
          float edgeFade = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
          alpha *= edgeFade;
          // Mix colors
          vec3 color = mix(color1, color2, vUv.x);
          gl_FragColor = vec4(color, alpha);
        }
      `,
    })
  }, [])

  // Grid is at position [0, 0, -100] with GRID_SIZE = 400
  // Far edge of grid = -100 - (GRID_SIZE / 2) = -100 - 200 = -300
  const GRID_Z_POSITION = -100
  const horizonZ = GRID_Z_POSITION - GRID_SIZE / 2 // -300

  return (
    <mesh position={[0, 0, horizonZ + 10]} rotation={[-Math.PI / 3, 0, 0]}>
      <planeGeometry args={[GRID_SIZE * 3, 50]} />
      <primitive object={gradientMaterial} attach="material" />
    </mesh>
  )
}

// ============================================
// SCENE CONTROLLER - manages waveform triggers and scanline position
// ============================================
interface SceneControllerProps {
  particleCount?: number
  showScanline?: boolean
  showHorizonGlow?: boolean
  showLightBands?: boolean
  reducedMotion?: boolean
  colorMode?: TronColorMode
  onScanlineUpdate?: (position: ScanlinePosition) => void
  frequencyData?: Uint8Array | null
}

function SceneController({
  particleCount = 200,
  showScanline = true,
  showHorizonGlow = true,
  showLightBands = true,
  reducedMotion = false,
  colorMode = 'safe',
  onScanlineUpdate,
  frequencyData,
}: SceneControllerProps) {
  const [waveformActive, setWaveformActive] = useState(false)
  const prevT = useRef(0)
  const cameraInitialized = useRef(false)
  const { camera, size } = useThree()

  // Project 3D Z position to approximate screen Y coordinate
  const projectToScreenY = (z: number): number => {
    // Create a point at the scanline's 3D position
    const vector = new THREE.Vector3(0, 0.1, z) // y=0.1 is where scanline sits
    vector.project(camera)

    // Convert normalized device coordinates to screen pixels
    // NDC y is -1 at bottom, +1 at top, so flip it
    const screenY = ((1 - vector.y) / 2) * size.height
    return screenY
  }

  // Track scanline position and notify callback
  const handleScanlinePosition = (z: number) => {
    const screenY = projectToScreenY(z)
    onScanlineUpdate?.({ z, screenY })
  }

  // Track cycle and decide waveform on/off at cycle start
  useFrame((state) => {
    const cycleTime = 8
    const t = (state.clock.elapsedTime % cycleTime) / cycleTime

    // Detect cycle reset (t wrapped from ~1 back to ~0)
    if (t < prevT.current - 0.5) {
      // New cycle started - 65% chance of waveform (up from ~50%)
      // Disable waveform if reduced motion is enabled
      setWaveformActive(!reducedMotion && Math.random() < 0.65)
    }
    prevT.current = t

    // Set camera look-at once on initialization
    if (!cameraInitialized.current) {
      state.camera.lookAt(0, 0, -50)
      cameraInitialized.current = true
    }
  })

  return (
    <>
      <ParallaxController />
      <TronGrid colorMode={colorMode} />
      {showHorizonGlow && <HorizonGlow colorMode={colorMode} />}
      {showLightBands && <LightBand />}
      {showScanline && (
        <Scanline
          waveformActive={waveformActive}
          onScanlinePosition={handleScanlinePosition}
          frequencyData={frequencyData}
          colorMode={colorMode}
        />
      )}
      <FloatingParticles count={particleCount} />
    </>
  )
}

// ============================================
// MAIN CANVAS EXPORT
// ============================================
export interface TronSceneProps {
  /** Number of floating particles */
  particleCount?: number
  /** Whether to show the scanning line effect */
  showScanline?: boolean
  /** Whether to show the horizon glow */
  showHorizonGlow?: boolean
  /** Whether to show the light band overlays */
  showLightBands?: boolean
  /** Reduced motion mode for accessibility/performance */
  reducedMotion?: boolean
  /** Color mode for theme (safe/alert/danger) */
  colorMode?: TronColorMode
  /** Callback when scanline position updates */
  onScanlineUpdate?: (position: ScanlinePosition) => void
  /** Audio frequency data for audio-reactive waveform */
  frequencyData?: Uint8Array | null
}

export function TronScene({
  particleCount = 200,
  showScanline = true,
  showHorizonGlow = true,
  showLightBands = true,
  reducedMotion = false,
  colorMode = 'safe',
  onScanlineUpdate,
  frequencyData,
}: TronSceneProps = {}) {
  const [scanlinePosition, setScanlinePosition] = useState<ScanlinePosition>({ z: 0, screenY: 0 })

  const handleScanlineUpdate = (position: ScanlinePosition) => {
    setScanlinePosition(position)
    onScanlineUpdate?.(position)
  }

  return (
    <ScanlineContext.Provider value={scanlinePosition}>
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
            position: [0, 25, 15], // High up (y=25), slightly in front (z=15)
            fov: 60,
            near: 0.1,
            far: 600,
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
          <SceneController
            particleCount={particleCount}
            showScanline={showScanline}
            showHorizonGlow={showHorizonGlow}
            showLightBands={showLightBands}
            reducedMotion={reducedMotion}
            colorMode={colorMode}
            onScanlineUpdate={handleScanlineUpdate}
            frequencyData={frequencyData}
          />

          {/* Fog for depth - use deep background color */}
          {/* @ts-ignore - React Three Fiber JSX types */}
          <fog attach="fog" args={['#090d18', 50, 250]} />
        </Canvas>
      </div>
    </ScanlineContext.Provider>
  )
}
