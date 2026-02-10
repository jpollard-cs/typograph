# Audio Controls UI - Visual Documentation

## Overview

The Tron-themed audio controls appear in the bottom-right corner of the landing page. They feature a futuristic aesthetic with teal glow effects and smooth animations.

## Control States

### 1. Default State (Not Playing, Not Hovering)

```
┌────────────────────────────┐
│                            │
│                            │
│                            │
│                            │
│                  ╔══╗ ╔══╗ │
│                  ║▶ ║ ║🔊║ │  ← 50% opacity
│                  ╚══╝ ╚══╝ │
└────────────────────────────┘
    Play Button  Volume Button
```

- **Play button (▶)**: Indicates ready to play
- **Volume button (🔊)**: Shows current speaker state
- **Opacity**: 0.5 (semi-transparent)
- **Position**: Fixed bottom-right (20px from edges)

### 2. Hover State

```
┌────────────────────────────┐
│                            │
│                            │
│                            │
│                            │
│                  ╔══╗ ╔══╗ │
│                  ║▶ ║ ║🔊║ │  ← 100% opacity + glow
│                  ╚══╝ ╚══╝ │
└────────────────────────────┘
```

- **Opacity**: 1.0 (fully visible)
- **Border**: Brighter teal (#2dd4bf)
- **Shadow**: 0 0 15px rgba(20, 184, 166, 0.4)
- **Scale**: 1.05 on individual button hover

### 3. Playing State

```
┌────────────────────────────┐
│                            │
│                            │
│                            │
│                            │
│                  ╔══╗ ╔══╗ │
│                  ║⏸ ║ ║🔊║ │  ← Pause icon shown
│                  ╚══╝ ╚══╝ │
└────────────────────────────┘
```

- **Play button**: Changes to pause (⏸)
- **ARIA label**: "Pause"
- **Title**: "Pause music"

### 4. Muted State

```
┌────────────────────────────┐
│                            │
│                            │
│                            │
│                            │
│                  ╔══╗ ╔══╗ │
│                  ║⏸ ║ ║🔇║ │  ← Muted icon
│                  ╚══╝ ╚══╝ │
└────────────────────────────┘
```

- **Volume button**: Shows muted speaker (🔇)
- **ARIA label**: "Unmute"

### 5. Volume Slider (Hover on Volume Button)

```
┌────────────────────────────┐
│                            │
│                            │
│                            │
│   ╔═══════════════╗        │
│   ║ ●─────────── ║ ╔══╗    │  ← Slider appears
│   ╚═══════════════╝ ║🔊║    │
│                     ╚══╝    │
└────────────────────────────┘
      Volume Slider (0-100%)
```

- **Slider width**: 100px
- **Animation**: Slides in from right
- **Background**: Tron-themed with blur effect
- **Thumb**: Teal circle with glow
- **Range**: 0-100%

### 6. Volume States (Icon Changes)

```
Volume 0%:     🔈 (low volume icon)
Volume 1-50%:  🔉 (medium volume icon)
Volume 51-100%: 🔊 (high volume icon)
Muted:         🔇 (muted icon)
```

## Mobile View (< 480px)

```
┌──────────────────┐
│                  │
│                  │
│                  │
│                  │
│            ╔═╗ ╔═╗│  ← Smaller buttons (36x36)
│            ║▶║ ║🔊║│
│            ╚═╝ ╚═╝│  ← Positioned 10px from edges
└──────────────────┘
```

- **Button size**: 36x36px (touch-friendly)
- **Position**: 10px from bottom-right
- **Font size**: 14px
- **Slider width**: 80px (when visible)

## Accessibility Features

### ARIA Labels

- **Play button**: `aria-label="Play"` / `aria-label="Pause"`
- **Volume button**: `aria-label="Mute"` / `aria-label="Unmute"`
- **Volume slider**: `aria-label="Volume"` with dynamic title

### Keyboard Support

- Buttons are keyboard-focusable
- Volume slider accessible via keyboard
- Standard range input controls (arrow keys)

### Screen Reader Announcements

- State changes announced via ARIA labels
- Volume percentage included in slider title
- Context-aware labels (Play/Pause, Mute/Unmute)

## Color Palette

- **Primary**: #14b8a6 (teal-500)
- **Hover**: #2dd4bf (teal-400)
- **Background**: rgba(10, 10, 15, 0.8) (dark with transparency)
- **Border**: rgba(20, 184, 166, 0.5) (teal with 50% opacity)
- **Glow**: rgba(20, 184, 166, 0.4) (teal shadow)

## Animation Details

### Slide-In Animation (Volume Slider)

```css
@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(-50%) translateX(10px);
  }
  to {
    opacity: 1;
    transform: translateY(-50%) translateX(0);
  }
}
```

- **Duration**: 0.2s
- **Easing**: ease-out

### Hover Transitions

- **Opacity**: 0.2s ease
- **Scale**: 0.2s ease
- **Border/Shadow**: 0.2s ease

## Integration with Tron Scene

When audio is playing:

1. Audio analyzer extracts frequency data (128 bins)
2. Frequency data flows: `useAudioAnalyser` → `TronAudioControls` → `LandingPage` → `TronScene` → `Scanline`
3. Scanline waveform responds in real-time to audio frequencies
4. Bass frequencies (left side) react to low tones
5. Treble frequencies (right side) react to high tones

## Persistent State

- **Mute preference**: Saved to `localStorage` as `tron-audio-muted` (true/false)
- **Volume level**: Saved to `localStorage` as `tron-audio-volume` (0.0-1.0)
- State restored automatically on page load
- Graceful fallback if localStorage unavailable

## Browser Compatibility

- **Modern browsers**: Full support (Chrome, Firefox, Safari, Edge)
- **Web Audio API**: Required for frequency analysis
- **CSS features**: backdrop-filter, custom properties, animations
- **Fallback**: Controls still functional without audio file
