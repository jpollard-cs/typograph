import type { IThemePlugin } from '../types'

export const BUILTIN_THEME_PLUGINS: IThemePlugin[] = [
  {
    id: 'light',
    label: 'Light',
    description: 'Clean light background with dark text.',
    sortOrder: 10,
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'Dark background with light text.',
    sortOrder: 20,
  },
  {
    id: 'neutral',
    label: 'Neutral',
    description: 'Balanced neutral tones for technical documents.',
    sortOrder: 30,
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    description: 'Engineering blueprint look for architecture diagrams.',
    sortOrder: 40,
  },
  {
    id: 'pastel',
    label: 'Pastel',
    description: 'Soft pastel palette for creative flows.',
    sortOrder: 50,
  },
  {
    id: 'tron',
    label: '✨ Tron Glow',
    description: 'Futuristic Tron-inspired theme with glow effects.',
    sortOrder: 60,
  },
  {
    id: 'tron-music',
    label: '☝🏻 that, but with music',
    description: 'Tron theme with audio-reactive waveform effects.',
    sortOrder: 70,
  },
]
