import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useRef, useMemo, useEffect } from 'react'
import * as THREE from 'three'

import { TRON_THREE_COLORS, TRON_MODE_THREE_COLORS, type TronColorMode } from './styles/tron-colors'
import { TronCursorTrail } from './TronCursorTrail'
import { ScanlinePosition, ScanlineContext, ScanlineStore } from './TronSceneContext'

// ============================================
// CONSTANTS
// ============================================
const GRID_SIZE = 400
const GRID_DIVISIONS = 100

// ============================================
// AUDIO UTILS
// ============================================
// Get average frequency for a range (0-1)
// highIndex is EXCLUSIVE (standard JavaScript slice/substring behavior)
function getAverageFrequency(data: Uint8Array, lowIndex: number, highIndex: number): number {
  if (!data || highIndex <= lowIndex) return 0
  let sum = 0
  // Safe clamp
  const end = Math.min(highIndex, data.length)
  for (let i = lowIndex; i < end; i++) {
    sum += data[i]
  }
  return sum / (end - lowIndex) / 255.0
}

// ============================================
// TRON GRID COMPONENT - REACTIVE
// ============================================
function TronGrid({
  colorMode = 'safe',
  frequencyData,
}: {
  colorMode?: TronColorMode
  frequencyData?: Uint8Array | null
}) {
  const gridRef = useRef<THREE.Group>(null)
  const materialRef = useRef<THREE.LineBasicMaterial>(null)

  // Base colors
  const primaryColor = new THREE.Color(TRON_MODE_THREE_COLORS[colorMode].primary)
  const flashColor = new THREE.Color(0xffffff) // White flash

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

  useFrame(() => {
    if (!materialRef.current) return

    // Audio Reaction: Bass Pulse
    // Low frequencies (0-10% of spectrum)
    let intensity = 0
    if (frequencyData) {
      const bassRange = Math.floor(frequencyData.length * 0.1)
      intensity = getAverageFrequency(frequencyData, 0, bassRange)
    }

    // Pulse opacity and color mix
    // Base opacity 0.4, max 0.9 on beat
    const targetOpacity = 0.4 + intensity * 0.5
    materialRef.current.opacity += (targetOpacity - materialRef.current.opacity) * 0.1

    // Mix white into color on heavy beats (intensity > 0.6)
    if (intensity > 0.6) {
      materialRef.current.color.lerp(flashColor, 0.2)
    } else {
      materialRef.current.color.lerp(primaryColor, 0.1)
    }
  })

  return (
    <group ref={gridRef} position={[0, 0, -100]}>
      <lineSegments geometry={gridGeometry}>
        <lineBasicMaterial
          ref={materialRef}
          color={primaryColor}
          transparent={true}
          opacity={0.4}
        />
      </lineSegments>
    </group>
  )
}

// ============================================
// ANIMATED SCANLINE COMPONENT
// ============================================
// ============================================
// FLOATING BITS (TRON ORBS)
// ============================================
function FloatingBits({ frequencyData }: { frequencyData?: Uint8Array | null }) {
  const count = 5
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  // Random positions for bits
  const bits = useMemo(() => {
    return Array.from({ length: count }, () => ({
      position: new THREE.Vector3(
        (Math.random() - 0.5) * GRID_SIZE * 0.8, // Stay within grid width
        Math.random() * 8 + 2, // Lower: 2-10 units above grid (not in sky)
        -100 + (Math.random() - 0.5) * GRID_SIZE * 0.6 // Stay on grid Z range
      ),
      rotationSpeed: (Math.random() + 0.5) * 0.02,
      scaleBase: Math.random() * 0.5 + 0.5,
    }))
  }, [count])

  useFrame((state) => {
    if (!meshRef.current) return

    // Audio Reaction: Treble / Mids
    // Mid-High frequencies (40-80% of spectrum)
    let audioScale = 0
    if (frequencyData) {
      const start = Math.floor(frequencyData.length * 0.4)
      const end = Math.floor(frequencyData.length * 0.8)
      audioScale = getAverageFrequency(frequencyData, start, end)
    }

    bits.forEach((bit, i) => {
      // Rotate
      const t = state.clock.elapsedTime
      dummy.rotation.set(t * bit.rotationSpeed + i, t * bit.rotationSpeed, 0)

      // Position with slight hover (clamped to stay below horizon)
      dummy.position.copy(bit.position)
      dummy.position.y = Math.min(bit.position.y + Math.sin(t + i) * 2, 12)

      // Scale responds to audio
      const currentScale = bit.scaleBase + audioScale * 2.0 // Pop on treble
      dummy.scale.setScalar(currentScale)

      dummy.updateMatrix()
      meshRef.current!.setMatrixAt(i, dummy.matrix)
    })
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <dodecahedronGeometry args={[2, 0]} />
      <meshStandardMaterial
        color={0xff6644}
        emissive={0xff6644}
        emissiveIntensity={2}
        wireframe={true}
        transparent
        opacity={0.8}
      />
    </instancedMesh>
  )
}

// ============================================
// SIMPLE SCANLINE BEAM
// ============================================
function Scanline({
  onScanlinePosition,
  frequencyData,
}: {
  onScanlinePosition?: (z: number) => void
  frequencyData?: Uint8Array | null
}) {
  const groupRef = useRef<THREE.Group>(null)
  const lineRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (!groupRef.current) return

    // 1. ANIMATION LOOP
    const cycleTime = 8
    const t = (state.clock.elapsedTime % cycleTime) / cycleTime
    const startZ = 20 // Start near camera
    const endZ = -150 // Stop at visual horizon (where grid meets sky)
    const currentZ = startZ + (endZ - startZ) * t

    groupRef.current.position.z = currentZ
    onScanlinePosition?.(currentZ)

    // Audio Reaction: Add brightness (don't multiply, so base is always visible)
    let audioBoost = 0
    if (frequencyData) {
      audioBoost = getAverageFrequency(frequencyData, 0, frequencyData.length) * 2.0
    }

    // Fade out as we approach the end (last 30% of sweep)
    const fadeStart = 0.7 // Start fading at 70% through sweep
    const fadeProgress = t > fadeStart ? (t - fadeStart) / (1 - fadeStart) : 0
    const horizonFade = 1 - fadeProgress

    // Pulse the material - audio ADDS to base intensity
    if (lineRef.current) {
      const mat = lineRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = (2.0 + audioBoost) * horizonFade
      mat.opacity = 0.9 * horizonFade
      // Ensure color stays red (fixing black line regression)
      mat.color.setHex(0xff4422)
      mat.emissive.setHex(0xff4422)
    }

    // Enhanced ghost trails with glass-like layering effect
    const ghosts = groupRef.current.children.slice(1)
    ghosts.forEach((ghost, i) => {
      const mesh = ghost as THREE.Mesh
      if (mesh.material instanceof THREE.MeshBasicMaterial) {
        // Glass layers have higher base opacity and subtle audio pulse
        const baseOpacity = i === 0 ? 0.5 : 0.35
        const glassBoost = audioBoost * 0.2 // Subtle audio response for glass
        mesh.material.opacity = Math.min(0.8, baseOpacity + glassBoost) * horizonFade
      }
    })
  })

  return (
    <group ref={groupRef}>
      {/* Central Beam */}
      <mesh ref={lineRef} rotation={[0, 0, Math.PI / 2]} position={[0, 0, 0]}>
        <cylinderGeometry args={[0.3, 0.3, GRID_SIZE * 2, 8]} />
        <meshStandardMaterial
          color={0xff4422}
          emissive={0xff4422}
          emissiveIntensity={2}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Glass Layer Effect - Multiple transparent planes behind the scanline */}
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, -0.5, 3]}>
        <cylinderGeometry args={[0.15, 0.15, GRID_SIZE * 2, 8]} />
        <meshStandardMaterial
          color={0xff6644}
          emissive={0xff4422}
          emissiveIntensity={0.8}
          transparent
          opacity={0.5}
        />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, -1.0, 6]}>
        <cylinderGeometry args={[0.1, 0.1, GRID_SIZE * 2, 8]} />
        <meshStandardMaterial
          color={0xff8866}
          emissive={0xff4422}
          emissiveIntensity={0.5}
          transparent
          opacity={0.4}
        />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, -1.5, 9]}>
        <cylinderGeometry args={[0.08, 0.08, GRID_SIZE * 2, 8]} />
        <meshStandardMaterial
          color={0xffaa88}
          emissive={0xff4422}
          emissiveIntensity={0.3}
          transparent
          opacity={0.3}
        />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, -2.0, 12]}>
        <cylinderGeometry args={[0.05, 0.05, GRID_SIZE * 2, 8]} />
        <meshStandardMaterial
          color={0xffccaa}
          emissive={0xff4422}
          emissiveIntensity={0.2}
          transparent
          opacity={0.2}
        />
      </mesh>
    </group>
  )
}

// ============================================
// PARTICLE CONNECTIONS (CONSTELLATION EFFECT)
// ============================================
function ParticleConnections({
  particlesRef,
  particleCount,
  connectionDistance = 3,
}: {
  particlesRef: React.RefObject<Array<{ position: THREE.Vector3 }>>
  particleCount: number
  connectionDistance?: number
}) {
  const linesRef = useRef<THREE.LineSegments>(null)

  const { geometry, material } = useMemo(() => {
    // Pre-allocate for maximum possible connections
    // Using EXACT max possible connections n*(n-1)/2 to prevent buffer overflow crashes
    // Use particleCount (not particles.length) since particles array may be empty on first render
    const maxConnections = (particleCount * (particleCount - 1)) / 2
    const positions = new Float32Array(maxConnections * 6) // 2 points per line, 3 coords each
    const colors = new Float32Array(maxConnections * 6) // RGB for each vertex

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setDrawRange(0, 0) // Start with nothing drawn

    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    return { geometry: geo, material: mat }
  }, [particleCount])

  // Frame counter for skipping expensive updates
  const frameCount = useRef(0)

  useFrame(() => {
    if (!linesRef.current) return

    // Access current particles via ref (not stale closure)
    const particles = particlesRef.current
    if (!particles || particles.length === 0) return

    // Only update connections every 3 frames to reduce O(N²) overhead
    frameCount.current++
    if (frameCount.current % 3 !== 0) return

    const positions = geometry.attributes.position.array as Float32Array
    const colors = geometry.attributes.color.array as Float32Array
    let lineIndex = 0

    // Check all particle pairs for connections
    const connectionDistSq = connectionDistance * connectionDistance

    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const distSq = particles[i].position.distanceToSquared(particles[j].position)

        if (distSq < connectionDistSq) {
          const dist = Math.sqrt(distSq)
          let opacity = 1 - dist / connectionDistance
          opacity = opacity * opacity // Quadratic falloff for faster visual decay

          // First vertex
          positions[lineIndex * 6 + 0] = particles[i].position.x
          positions[lineIndex * 6 + 1] = particles[i].position.y
          positions[lineIndex * 6 + 2] = particles[i].position.z

          // Second vertex
          positions[lineIndex * 6 + 3] = particles[j].position.x
          positions[lineIndex * 6 + 4] = particles[j].position.y
          positions[lineIndex * 6 + 5] = particles[j].position.z

          // Color (cyan, fading with distance) - matches Tron theme
          const cyan = 0.71 * opacity // #00b4ff
          colors[lineIndex * 6 + 0] = 0.0 * opacity // R
          colors[lineIndex * 6 + 1] = cyan // G (actually more blue-ish for cyan)
          colors[lineIndex * 6 + 2] = 1.0 * opacity // B
          colors[lineIndex * 6 + 3] = 0.0 * opacity
          colors[lineIndex * 6 + 4] = cyan
          colors[lineIndex * 6 + 5] = 1.0 * opacity

          lineIndex++
        }
      }
    }

    geometry.setDrawRange(0, lineIndex * 2) // 2 vertices per line
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.color.needsUpdate = true
  })

  return (
    <lineSegments ref={linesRef} geometry={geometry} material={material} frustumCulled={false} />
  )
}

// ============================================
// FLOATING PARTICLES - Contained constellation
// ============================================
// Particle area - spans full grid width with offscreen buffer for in/out
const PARTICLE_AREA = { width: 300, height: 80, x: 0, y: 40, z: -80 }

function FloatingParticles({
  count = 60,
  connectionDistance = 15,
  frequencyData,
}: {
  count?: number
  connectionDistance?: number
  frequencyData?: Uint8Array | null
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null)

  // Generate random positions and velocities - store in ref so connections can access
  const particlesRef = useRef<
    Array<{
      position: THREE.Vector3
      velocity: THREE.Vector3
      scale: number
      baseVelocity: THREE.Vector3
    }>
  >([])

  // Initialize particles within contained bounds
  const hw = PARTICLE_AREA.width / 2
  const hh = PARTICLE_AREA.height / 2
  useMemo(() => {
    particlesRef.current = []
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 0.03,
        (Math.random() - 0.5) * 0.02,
        0 // Keep in panel plane
      )
      particlesRef.current.push({
        position: new THREE.Vector3(
          (Math.random() - 0.5) * hw * 2 + PARTICLE_AREA.x,
          (Math.random() - 0.5) * hh * 2 + PARTICLE_AREA.y,
          PARTICLE_AREA.z + (Math.random() - 0.5) * 2
        ),
        velocity: v.clone(),
        baseVelocity: v.clone(),
        scale: Math.random() * 0.35 + 0.15,
      })
    }
  }, [count, hw, hh])

  const tempObject = useMemo(() => new THREE.Object3D(), [])

  useFrame(() => {
    if (!meshRef.current) return

    // Audio Reaction: Gentle speed boost on volume (don't make it too fast!)
    let speedMult = 1.0
    if (frequencyData) {
      const vol = getAverageFrequency(frequencyData, 0, frequencyData.length)
      speedMult = 1.0 + vol * 2.0 // Max 3x speed, not 11x
    }

    particlesRef.current.forEach((particle, i) => {
      // Apply velocity
      particle.velocity.copy(particle.baseVelocity).multiplyScalar(speedMult)
      particle.position.add(particle.velocity)

      // Bounce off area edges
      if (particle.position.x > PARTICLE_AREA.x + hw) {
        particle.baseVelocity.x *= -1
        particle.position.x = PARTICLE_AREA.x + hw
      }
      if (particle.position.x < PARTICLE_AREA.x - hw) {
        particle.baseVelocity.x *= -1
        particle.position.x = PARTICLE_AREA.x - hw
      }
      if (particle.position.y > PARTICLE_AREA.y + hh) {
        particle.baseVelocity.y *= -1
        particle.position.y = PARTICLE_AREA.y + hh
      }
      if (particle.position.y < PARTICLE_AREA.y - hh) {
        particle.baseVelocity.y *= -1
        particle.position.y = PARTICLE_AREA.y - hh
      }

      tempObject.position.copy(particle.position)
      tempObject.scale.setScalar(particle.scale)
      tempObject.updateMatrix()
      meshRef.current!.setMatrixAt(i, tempObject.matrix)
    })

    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {/* Particle spheres - constrained to a visible area */}
      <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
        <sphereGeometry args={[0.4, 12, 12]} />
        <meshStandardMaterial
          color={0x00b4ff}
          emissive={0x00b4ff}
          emissiveIntensity={1.5}
          transparent
          opacity={0.9}
        />
      </instancedMesh>

      {/* Connecting lines between nearby particles */}
      <ParticleConnections
        particlesRef={particlesRef}
        particleCount={count}
        connectionDistance={connectionDistance}
      />
    </group>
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

    // Fade in/out at edges (max 30% opacity = 70% transparent)
    const material = meshRef.current.material as THREE.MeshStandardMaterial
    const edgeFade = Math.sin(progress * Math.PI)
    material.opacity = edgeFade * 0.3
    material.emissiveIntensity = edgeFade * 0.5
  })

  const bandMaterial = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: TRON_THREE_COLORS.cyan,
      emissive: TRON_THREE_COLORS.cyan,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.2,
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
  connectionDistance?: number
}

function SceneController({
  particleCount = 150,
  connectionDistance = 15,
  showScanline = true,
  showHorizonGlow = true,
  showLightBands = true,
  reducedMotion: _reducedMotion = false, // Unused
  colorMode = 'safe',
  onScanlineUpdate,
  frequencyData,
}: SceneControllerProps) {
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

  // Track scanline position
  const handleScanlinePosition = (z: number) => {
    const screenY = projectToScreenY(z)
    onScanlineUpdate?.({ z, screenY })
  }

  // Initial camera setup
  useFrame((state) => {
    if (!cameraInitialized.current) {
      state.camera.lookAt(0, 0, -50)
      cameraInitialized.current = true
    }
  })

  return (
    <>
      <ParallaxController />
      <TronGrid colorMode={colorMode} frequencyData={frequencyData} />
      {showHorizonGlow && <HorizonGlow colorMode={colorMode} />}
      {showLightBands && <LightBand />}

      {showScanline && (
        <Scanline onScanlinePosition={handleScanlinePosition} frequencyData={frequencyData} />
      )}

      {/* New Floating Bits */}
      <FloatingBits frequencyData={frequencyData} />

      {/* Cursor Trail - Tron Light Cycle Effect */}
      <TronCursorTrail frequencyData={frequencyData} />

      {/* Particles react to volume */}
      <FloatingParticles
        count={particleCount}
        connectionDistance={connectionDistance}
        frequencyData={frequencyData}
      />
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
  /** Audio frequency data for audio-reactive waveform */
  frequencyData?: Uint8Array | null
  /** Distance for particle connections */
  connectionDistance?: number
}

export function TronScene({
  particleCount = 150,
  connectionDistance = 10,
  showScanline = true,
  showHorizonGlow = true,
  showLightBands = true,
  reducedMotion = false,
  colorMode = 'safe',
  onScanlineUpdate,
  frequencyData,
}: TronSceneProps = {}) {
  // Use a mutable store for high-frequency updates to avoid re-rendering the whole tree
  const store = useMemo(() => new ScanlineStore(), [])

  // Ref to track if we need to call the callback (optimization)
  const onScanlineUpdateRef = useRef(onScanlineUpdate)
  useEffect(() => {
    onScanlineUpdateRef.current = onScanlineUpdate
  }, [onScanlineUpdate])

  const handleScanlineUpdate = (position: ScanlinePosition) => {
    store.set(position)
    onScanlineUpdateRef.current?.(position)
  }

  return (
    <div className="tron-scene" style={{ width: '100%', height: '100%' }}>
      {/* 3D Scene */}
      <Canvas
        dpr={reducedMotion ? 1 : [1, 2]} // Lower DPR for reduced motion
        camera={{ position: [0, 25, 15], fov: 60 }} // Keeping original camera pos
        gl={{
          antialias: !reducedMotion,
          alpha: true,
          powerPreference: reducedMotion ? 'low-power' : 'high-performance',
        }}
      >
        <ScanlineContext.Provider value={store}>
          {/* Ambient lighting */}
          <ambientLight intensity={0.2} />

          {/* Main directional light for tube highlights */}
          <directionalLight position={[10, 20, 10]} intensity={2} color="white" />

          {/* Point light to enhance nearby 3D volume */}
          <pointLight position={[0, 10, 0]} intensity={1} distance={50} />

          {/* Scene content */}
          <SceneController
            particleCount={particleCount}
            connectionDistance={connectionDistance}
            showScanline={showScanline}
            showHorizonGlow={showHorizonGlow}
            showLightBands={showLightBands}
            reducedMotion={reducedMotion}
            colorMode={colorMode}
            onScanlineUpdate={handleScanlineUpdate}
            frequencyData={frequencyData}
          />

          {/* Fog for depth - use deep background color */}
          <fog attach="fog" args={['#090d18', 50, 250]} />
        </ScanlineContext.Provider>
      </Canvas>
    </div>
  )
}
