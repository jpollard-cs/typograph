import { TronBackground } from './TronBackground'

export function LandingBackground({ frequencyData }: { frequencyData?: Uint8Array | null }) {
  return (
    <div className="landing-background">
      <TronBackground
        opacity={0.8}
        particleCount={120}
        connectionDistance={15}
        showScanline={true}
        showHorizonGlow={true}
        className="landing-tron-bg"
        frequencyData={frequencyData}
      />
    </div>
  )
}
