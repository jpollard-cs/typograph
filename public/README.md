# Public Assets

## Audio File

The audio file `tron_theme_audio.mp3` should be placed in this directory for the audio-reactive scanline visualization feature to work.

**Expected File:** `public/tron_theme_audio.mp3`  
**Title:** "Event Horizon (The Parallax View)"

### Testing Without the Audio File

If the audio file is not present:

- The controls remain hidden until the browser-only audio mode is unlocked for the current page
- Once unlocked, the controls appear but never start playback automatically
- Clicking play will log a warning to the console about the missing file
- The scanline visualization will fall back to the fractal noise animation (the default behavior)

### Adding the Audio File

To enable full audio-reactive functionality:

1. Add your MP3 file to this directory as `tron_theme_audio.mp3`
2. Rebuild the application: `pnpm build`
3. The audio controls will now play the music and the scanline will react to the audio frequencies

### Creating a Test Audio File

For testing purposes, you can create a silent MP3 using ffmpeg:

```bash
ffmpeg -f lavfi -i anullsrc=r=44100:cl=stereo -t 10 -q:a 9 -acodec libmp3lame public/tron_theme_audio.mp3
```

Or use any MP3 file you have available for testing the audio-reactive features.
