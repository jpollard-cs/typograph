import { useState, useEffect, useRef, useCallback } from 'react'

interface AudioAnalyserState {
  isPlaying: boolean
  isMuted: boolean
  volume: number
  frequencyData: Uint8Array | null
  play: () => Promise<void>
  pause: () => void
  togglePlay: () => void
  toggleMute: () => void
  setVolume: (volume: number) => void
}

export function useAudioAnalyser(audioSrc: string): AudioAnalyserState {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolumeState] = useState(1)
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null)
  const animationFrameRef = useRef<number | undefined>(undefined)

  // Restore mute and volume preferences from localStorage after mount (avoids SSR issues)
  useEffect(() => {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      try {
        const savedMuted = localStorage.getItem('tron-audio-muted') === 'true'
        setIsMuted(savedMuted)
        const savedVolume = localStorage.getItem('tron-audio-volume')
        if (savedVolume) {
          const vol = parseFloat(savedVolume)
          if (!isNaN(vol) && vol >= 0 && vol <= 1) {
            setVolumeState(vol)
          }
        }
      } catch (e) {
        // Silently fail if localStorage access throws
        console.warn('Failed to load audio preferences:', e)
      }
    }
  }, [])

  // Keep the live audio element in sync with state restored after mount.
  useEffect(() => {
    if (!audioRef.current) return
    audioRef.current.muted = isMuted
    audioRef.current.volume = volume
  }, [isMuted, volume])

  // Initialize audio on first user interaction
  const initAudio = useCallback(() => {
    if (audioRef.current) return // Already initialized

    const audio = new Audio(audioSrc)
    audio.loop = true
    audio.crossOrigin = 'anonymous'
    audioRef.current = audio

    // Create audio context and analyser
    const audioContext = new AudioContext()
    const analyser = audioContext.createAnalyser()
    analyser.fftSize = 2048 // Higher resolution (1024 frequency bins)
    analyser.smoothingTimeConstant = 0.8

    const source = audioContext.createMediaElementSource(audio)
    source.connect(analyser)
    analyser.connect(audioContext.destination)

    audioContextRef.current = audioContext
    analyserRef.current = analyser
    sourceRef.current = source

    // Apply initial mute state and volume
    audio.muted = isMuted
    audio.volume = volume

    // Start animation loop for frequency data
    // Note: Creating Uint8Array each frame. While this has GC overhead,
    // it ensures type compatibility and the arrays are small (128 bytes)
    const updateFrequencyData = () => {
      if (analyserRef.current) {
        const data = new Uint8Array(analyserRef.current.frequencyBinCount)
        analyserRef.current.getByteFrequencyData(data)
        setFrequencyData(data)
      }
      animationFrameRef.current = requestAnimationFrame(updateFrequencyData)
    }
    updateFrequencyData()
  }, [audioSrc, isMuted, volume])

  const play = useCallback(async () => {
    initAudio()

    // Resume audio context if suspended (browser autoplay policy)
    if (audioContextRef.current?.state === 'suspended') {
      await audioContextRef.current.resume()
    }

    try {
      await audioRef.current?.play()
      setIsPlaying(true)
    } catch (e) {
      console.warn('Audio playback failed:', e)
    }
  }, [initAudio])

  const pause = useCallback(() => {
    audioRef.current?.pause()
    setIsPlaying(false)
  }, [])

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause()
    } else {
      void play()
    }
  }, [isPlaying, play, pause])

  const toggleMute = useCallback(() => {
    const newMuted = !isMuted
    setIsMuted(newMuted)
    if (audioRef.current) {
      audioRef.current.muted = newMuted
    }
    // Persist mute preference with error handling
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('tron-audio-muted', String(newMuted))
      }
    } catch (e) {
      // Silently fail if localStorage is not available or quota exceeded
      console.warn('Failed to save mute preference:', e)
    }
  }, [isMuted])

  const setVolume = useCallback((newVolume: number) => {
    const clampedVolume = Math.max(0, Math.min(1, newVolume))
    setVolumeState(clampedVolume)
    if (audioRef.current) {
      audioRef.current.volume = clampedVolume
    }
    // Persist volume preference with error handling
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('tron-audio-volume', String(clampedVolume))
      }
    } catch (e) {
      // Silently fail if localStorage is not available or quota exceeded
      console.warn('Failed to save volume preference:', e)
    }
  }, [])

  // Cleanup
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      audioRef.current?.pause()
      void audioContextRef.current?.close()
    }
  }, [])

  // Respect prefers-reduced-motion - listen for changes
  useEffect(() => {
    // Guard for SSR compatibility
    if (typeof window === 'undefined') return

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches && isPlaying) {
        pause()
      }
    }

    // Check initial state
    if (mediaQuery.matches && isPlaying) {
      pause()
    }

    // Listen for changes to motion preference
    mediaQuery.addEventListener('change', handleChange)

    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [isPlaying, pause])

  return {
    isPlaying,
    isMuted,
    volume,
    frequencyData,
    play,
    pause,
    togglePlay,
    toggleMute,
    setVolume,
  }
}
