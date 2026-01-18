import { useEffect, useState } from 'react'

import { useAudioAnalyser } from './hooks/useAudioAnalyser'
import './tron-audio-controls.css'

interface TronAudioControlsProps {
  audioSrc: string
  onFrequencyData?: (data: Uint8Array | null) => void
}

export function TronAudioControls({ audioSrc, onFrequencyData }: TronAudioControlsProps) {
  const { isPlaying, isMuted, volume, frequencyData, togglePlay, toggleMute, setVolume } =
    useAudioAnalyser(audioSrc)
  const [showVolumeSlider, setShowVolumeSlider] = useState(false)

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
      <div className="tron-volume-container">
        <button
          onClick={toggleMute}
          onMouseEnter={() => setShowVolumeSlider(true)}
          onMouseLeave={() => setShowVolumeSlider(false)}
          className="tron-audio-btn"
          aria-label={isMuted ? 'Unmute' : 'Mute'}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? '🔇' : volume > 0.5 ? '🔊' : volume > 0 ? '🔉' : '🔈'}
        </button>
        {showVolumeSlider && (
          <div
            className="tron-volume-slider-container"
            onMouseEnter={() => setShowVolumeSlider(true)}
            onMouseLeave={() => setShowVolumeSlider(false)}
          >
            <input
              type="range"
              min="0"
              max="100"
              value={volume * 100}
              onChange={(e) => setVolume(parseInt(e.target.value) / 100)}
              className="tron-volume-slider"
              aria-label="Volume"
              title={`Volume: ${Math.round(volume * 100)}%`}
            />
          </div>
        )}
      </div>
    </div>
  )
}
