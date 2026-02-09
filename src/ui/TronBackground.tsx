/* eslint-disable */
// @ts-nocheck
import { Canvas } from '@react-three/fiber'
import { TronScene } from './TronScene'

export interface TronBackgroundProps {
  /** Opacity of the entire background (0-1) */
  opacity?: number
  /** Number of floating particles */
  particleCount?: number
  /** Whether to show the scanning line effect */
  showScanline?: boolean
  /** Whether to show the horizon glow */
  showHorizonGlow?: boolean
  /** Reduced motion mode for accessibility/performance */
  reducedMotion?: boolean
  /** className for the container */
  className?: string
  /** Audio frequency data for audio-reactive waveform */
  /** Audio frequency data for audio-reactive waveform */
  frequencyData?: Uint8Array | null
  /** Distance for particle connections */
  connectionDistance?: number
}

export function TronBackground({
  opacity = 1,
  particleCount = 120,
  connectionDistance = 10,
  showScanline = true,
  showHorizonGlow = true,
  reducedMotion = false,
  className = '',
  frequencyData,
}: TronBackgroundProps) {
  return (
    <div
      className={`tron-background ${className}`}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 0,
        opacity,
        pointerEvents: 'none',
      }}
    >
      <TronScene
        particleCount={particleCount}
        showScanline={showScanline}
        showHorizonGlow={showHorizonGlow}
        reducedMotion={reducedMotion}
        connectionDistance={connectionDistance}
        frequencyData={frequencyData}
      />
    </div>
  )
}
