import { useEffect } from 'react'

import { useAudioAnalyser } from './hooks/useAudioAnalyser'
import './tron-audio-controls.css'

interface TronAudioControlsProps {
  audioSrc: string
  onFrequencyData?: (data: Uint8Array | null) => void
}

export function TronAudioControls({ audioSrc, onFrequencyData }: TronAudioControlsProps) {
  const { isPlaying, isMuted, frequencyData, togglePlay, toggleMute } = useAudioAnalyser(audioSrc)

  // Pass frequency data up to parent
  useEffect(() => {
    onFrequencyData?.(frequencyData)
  }, [frequencyData, onFrequencyData])

  return (
    <div className="tron-audio-controls">
      <button
        onClick={togglePlay}
        className="tron-audio-btn"
        aria-label={isPlaying ? 'Pause' : 'Play'}
        title={isPlaying ? 'Pause music' : 'Play music'}
      >
        {isPlaying ? '⏸' : '▶'}
      </button>
      <button
        onClick={toggleMute}
        className="tron-audio-btn"
        aria-label={isMuted ? 'Unmute' : 'Mute'}
        title={isMuted ? 'Unmute' : 'Mute'}
      >
        {isMuted ? '🔇' : '🔊'}
      </button>
    </div>
  )
}
