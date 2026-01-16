## Color Adjustment Request

To keep the Tron footer cohesive with the rest of the dark mode landing page theme, please use these colors instead:

### Grid Lines: Teal/Cyan `#14b8a6`

This sits between the green (primary) and blue (secondary) already on the page, creating a natural color bridge.

```css
/* Grid lines - use teal instead of cyan */
rgba(20, 184, 166, 0.3)  /* for horizontal lines */
rgba(20, 184, 166, 0.2)  /* for vertical lines */
```

### Horizon Glow: Purple `#a855f7`

This matches blob-4 already in the design, tying the footer to the background blobs.

```css
/* Horizon glow - purple to match existing purple blob */
background: radial-gradient(
  ellipse 80% 50% at 50% 100%,
  rgba(168, 85, 247, 0.4) 0%,
  rgba(139, 92, 246, 0.2) 40%,
  transparent 70%
);
```

### Scanline: Bright teal `#2dd4bf`

```css
background: linear-gradient(90deg, transparent, #2dd4bf, transparent);
```

This creates a nice color journey down the page:

- **Top**: Green particles and glows
- **Middle**: Blue/pink/purple blobs floating
- **Bottom**: Teal Tron grid with purple horizon

All cohesive but with variety! 🎨
