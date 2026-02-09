import { useFrame, useThree } from '@react-three/fiber'
import { useRef, useMemo, useEffect } from 'react'
import * as THREE from 'three'

// ============================================
// TRON CURSOR TRAIL - Light Cycle Wall Effect
// Proper Tron beam: glowing edges, semi-transparent middle, grid-bounded
// ============================================

const TRAIL_COLOR = 0xff4422 // Neon red/orange
const EDGE_GLOW_COLOR = 0xffaa66 // Brighter edge glow

// Vertex Shader - passes position info to fragment
const TRAIL_VERTEX_SHADER = `
  varying vec2 vUv;
  varying float vAlpha;
  attribute float alpha;
  
  void main() {
    vUv = uv;
    vAlpha = alpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Fragment Shader - creates glowing edges with transparent middle
const TRAIL_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform vec3 uEdgeColor;
  uniform float uTime;
  varying vec2 vUv;
  varying float vAlpha;
  
  void main() {
    // Distance from center (0 = center, 1 = edge)
    float distFromCenter = abs(vUv.y - 0.5) * 2.0;
    
    // Edge glow (bright at top/bottom edges)
    float edgeGlow = pow(distFromCenter, 3.0);
    
    // Center transparency (less opaque in middle)
    float centerAlpha = 0.3 + edgeGlow * 0.7;
    
    // Mix colors: edge color at edges, main color in middle
    vec3 finalColor = mix(uColor, uEdgeColor, edgeGlow);
    
    // Add subtle pulse
    float pulse = 0.9 + sin(uTime * 2.0) * 0.1;
    
    // Final alpha: base alpha (horizontal decay) * center alpha (vertical gradient)
    float finalAlpha = vAlpha * centerAlpha * pulse;
    
    gl_FragColor = vec4(finalColor * (1.0 + edgeGlow * 0.5), finalAlpha);
  }
`

interface TronCursorTrailProps {
  enabled?: boolean
  trailLength?: number
  wallHeight?: number
  frequencyData?: Uint8Array | null
}

// Grid bounds (matching visible grid area - stops at horizon)
const GRID_SIZE = 400
const GRID_Z_START = 50 // Near camera
const GRID_Z_END = -150 // Visual horizon (where grid meets sky)

export function TronCursorTrail({
  enabled = true,
  trailLength = 80,
  wallHeight = 4, // Reduced height (was 6)
  frequencyData,
}: TronCursorTrailProps) {
  const groupRef = useRef<THREE.Group>(null)
  const { camera, gl } = useThree()

  // Position buffer - stores trail points in world coordinates
  const positionsRef = useRef<THREE.Vector3[]>([])
  const alphasRef = useRef<number[]>([]) // Per-segment alpha for wall decay

  const mouseNDC = useRef(new THREE.Vector2(0, 0))
  const isOverGrid = useRef(false)
  const raycaster = useMemo(() => new THREE.Raycaster(), [])

  // Ground plane for raycasting (Y=0)
  const groundPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])

  // Initialize position buffer
  useEffect(() => {
    positionsRef.current = Array.from({ length: trailLength }, () => new THREE.Vector3(0, 0, -100))
    alphasRef.current = Array.from({ length: trailLength }, () => 0)
    // edgeAlphasRef removed
  }, [trailLength])

  // Track mouse movement on window
  useEffect(() => {
    if (!enabled) return

    const canvas = gl.domElement

    const handleMove = (e: MouseEvent | TouchEvent) => {
      let clientX: number, clientY: number

      if ('touches' in e && e.touches.length > 0) {
        clientX = e.touches[0].clientX
        clientY = e.touches[0].clientY
      } else if ('clientX' in e) {
        clientX = e.clientX
        clientY = e.clientY
      } else {
        return
      }

      const canvasRect = canvas.getBoundingClientRect()
      mouseNDC.current.x = ((clientX - canvasRect.left) / canvasRect.width) * 2 - 1
      mouseNDC.current.y = -((clientY - canvasRect.top) / canvasRect.height) * 2 + 1
    }

    window.addEventListener('mousemove', handleMove, { passive: true })
    window.addEventListener('touchmove', handleMove, { passive: true })

    return () => {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('touchmove', handleMove)
    }
  }, [enabled, gl.domElement])

  // Create wall geometry with proper UVs for shader
  const wallGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()

    // 4 vertices per segment (bottom-left, top-left, bottom-right, top-right)
    const vertexCount = trailLength * 2
    const positions = new Float32Array(vertexCount * 3)
    const uvs = new Float32Array(vertexCount * 2)
    const alphas = new Float32Array(vertexCount)
    const indices: number[] = []

    // Create quad indices
    for (let i = 0; i < trailLength - 1; i++) {
      const bl = i * 2 // bottom-left
      const tl = i * 2 + 1 // top-left
      const br = (i + 1) * 2 // bottom-right
      const tr = (i + 1) * 2 + 1 // top-right

      indices.push(bl, br, tl)
      indices.push(tl, br, tr)
    }

    // Initialize UVs (v = 0 at bottom, v = 1 at top)
    for (let i = 0; i < trailLength; i++) {
      uvs[i * 4 + 0] = i / trailLength // bottom u
      uvs[i * 4 + 1] = 0 // bottom v
      uvs[i * 4 + 2] = i / trailLength // top u
      uvs[i * 4 + 3] = 1 // top v
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1))
    geo.setIndex(indices)

    return geo
  }, [trailLength])

  // Shader material
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(TRAIL_COLOR) },
        uEdgeColor: { value: new THREE.Color(EDGE_GLOW_COLOR) },
        uTime: { value: 0 },
      },
      vertexShader: TRAIL_VERTEX_SHADER,
      fragmentShader: TRAIL_FRAGMENT_SHADER,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  }, [])

  // Update loop
  useFrame((state, delta) => {
    if (!enabled || !groupRef.current) return

    const time = state.clock.elapsedTime
    material.uniforms.uTime.value = time

    // Raycast to find cursor world position
    raycaster.setFromCamera(mouseNDC.current, camera)
    const intersectPoint = new THREE.Vector3()

    const hasIntersection = raycaster.ray.intersectPlane(groundPlane, intersectPoint) !== null

    // Check if cursor is over the grid area
    // Grid bounds are generous to allow cursor trail across visible area
    const withinGridX = intersectPoint.x >= -GRID_SIZE / 2 && intersectPoint.x <= GRID_SIZE / 2
    const withinGridZ = intersectPoint.z >= GRID_Z_END && intersectPoint.z <= GRID_Z_START + 50
    isOverGrid.current = hasIntersection && withinGridX && withinGridZ

    // Audio reactivity
    let heightMult = 1.0
    if (frequencyData) {
      let sum = 0
      for (let i = 0; i < Math.min(10, frequencyData.length); i++) {
        sum += frequencyData[i]
      }
      heightMult = 1.0 + (sum / 10 / 255) * 0.3
    }

    const currentHeight = wallHeight * heightMult

    // Shift buffer
    if (positionsRef.current.length < 2) return // Ensure buffer is initialized

    for (let i = positionsRef.current.length - 1; i > 0; i--) {
      positionsRef.current[i].copy(positionsRef.current[i - 1])
      alphasRef.current[i] = alphasRef.current[i - 1]
    }

    // Add new point only if over grid
    if (isOverGrid.current) {
      positionsRef.current[0].copy(intersectPoint)
      positionsRef.current[0].y = 0
      alphasRef.current[0] = 1.0
    } else {
      // Keep last position, but don't add new points
      // Just copy previous position to avoid gaps
      if (positionsRef.current.length > 1) {
        positionsRef.current[0].copy(positionsRef.current[1])
      }
      alphasRef.current[0] = alphasRef.current[1] || 0
    }

    // Wall decay: standard rate
    // Use time-based decay for consistency across framerates
    const DECAY_SPEED = 1.2 // units per second
    const wallDecay = DECAY_SPEED * delta

    for (let i = alphasRef.current.length - 1; i >= 0; i--) {
      alphasRef.current[i] = Math.max(0, alphasRef.current[i] - wallDecay)

      // Contagious: if next segment is faded, this one fades faster
      if (i < alphasRef.current.length - 1) {
        const neighborAlpha = alphasRef.current[i + 1]
        if (neighborAlpha < alphasRef.current[i] - 0.1) {
          alphasRef.current[i] = Math.max(neighborAlpha + 0.1, alphasRef.current[i] - wallDecay * 3)
        }
      }
    }

    // Edge decay: slower, more persistent glow

    // Update wall geometry with smoothed positions
    const positions = wallGeometry.attributes.position.array as Float32Array
    const alphas = wallGeometry.attributes.alpha.array as Float32Array

    for (let i = 0; i < trailLength; i++) {
      // Smooth positions using neighbors (simple moving average)
      let smoothX = positionsRef.current[i].x
      let smoothZ = positionsRef.current[i].z
      let count = 1

      if (i > 0) {
        smoothX += positionsRef.current[i - 1].x
        smoothZ += positionsRef.current[i - 1].z
        count++
      }
      if (i < trailLength - 1) {
        smoothX += positionsRef.current[i + 1].x
        smoothZ += positionsRef.current[i + 1].z
        count++
      }

      smoothX /= count
      smoothZ /= count

      const alpha = alphasRef.current[i]

      // Bottom vertex (consistent height)
      positions[i * 6 + 0] = smoothX
      positions[i * 6 + 1] = 0.1
      positions[i * 6 + 2] = smoothZ

      // Top vertex (consistent height - no tapering)
      positions[i * 6 + 3] = smoothX
      positions[i * 6 + 4] = 0.1 + currentHeight
      positions[i * 6 + 5] = smoothZ

      // Alpha (same for top and bottom - horizontal decay only)
      alphas[i * 2 + 0] = alpha
      alphas[i * 2 + 1] = alpha
    }

    // output update
    wallGeometry.attributes.position.needsUpdate = true
    wallGeometry.attributes.alpha.needsUpdate = true
    wallGeometry.computeBoundingSphere()
  })

  if (!enabled) return null

  return (
    <group ref={groupRef}>
      {/* Main wall with gradient */}
      <mesh geometry={wallGeometry} material={material} renderOrder={1} />
    </group>
  )
}
