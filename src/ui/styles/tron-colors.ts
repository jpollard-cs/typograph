/**
 * Tron: Legacy Authentic Color Palette
 * Inspired by the visual design of Tron: Legacy film
 */

import * as THREE from 'three'

// ============================================
// TRON COLOR PALETTE (HEX VALUES)
// ============================================

export const TRON_COLORS = {
  // Primary Blue/Neon (main character glow) - purer blue, less green
  cyan: '#00b4ff', // Purer blue-cyan
  cyanBright: '#00c8ff', // Bright blue

  // Blue (grid, secondary lights)
  blue: '#0088ff', // Deep neon blue
  blueDark: '#0044cc',

  // Purple (horizon, accents)
  purple: '#a37cff',
  purpleBright: '#d093ff',

  // Neon Yellow (UI highlights, energy streaks)
  yellow: '#ffe63c',
  yellowBright: '#fff980',

  // Orange-Red (danger, alert, hostile systems)
  orange: '#ff5322',
  red: '#fe2100',

  // Deep Backgrounds
  bgDeep: '#090d18',
  bgDark: '#18181a',
  bgSlate: '#1c2332',

  // Utility
  white: '#ffffff',
  black: '#000000',
} as const

// ============================================
// THREE.JS COLOR CONSTANTS
// ============================================

export const TRON_THREE_COLORS = {
  // Primary Cyan/Neon
  cyan: new THREE.Color(TRON_COLORS.cyan),
  cyanBright: new THREE.Color(TRON_COLORS.cyanBright),

  // Blue
  blue: new THREE.Color(TRON_COLORS.blue),
  blueDark: new THREE.Color(TRON_COLORS.blueDark),

  // Purple
  purple: new THREE.Color(TRON_COLORS.purple),
  purpleBright: new THREE.Color(TRON_COLORS.purpleBright),

  // Neon Yellow
  yellow: new THREE.Color(TRON_COLORS.yellow),
  yellowBright: new THREE.Color(TRON_COLORS.yellowBright),

  // Orange-Red (Alert/Danger)
  orange: new THREE.Color(TRON_COLORS.orange),
  red: new THREE.Color(TRON_COLORS.red),

  // Backgrounds
  bgDeep: new THREE.Color(TRON_COLORS.bgDeep),
  bgDark: new THREE.Color(TRON_COLORS.bgDark),
  bgSlate: new THREE.Color(TRON_COLORS.bgSlate),
} as const

// ============================================
// CSS VARIABLE STRINGS
// For use in inline styles and CSS-in-JS
// ============================================

export const TRON_CSS_VARS = {
  '--tron-cyan': TRON_COLORS.cyan,
  '--tron-cyan-bright': TRON_COLORS.cyanBright,
  '--tron-blue': TRON_COLORS.blue,
  '--tron-blue-dark': TRON_COLORS.blueDark,
  '--tron-purple': TRON_COLORS.purple,
  '--tron-purple-bright': TRON_COLORS.purpleBright,
  '--tron-yellow': TRON_COLORS.yellow,
  '--tron-yellow-bright': TRON_COLORS.yellowBright,
  '--tron-orange': TRON_COLORS.orange,
  '--tron-red': TRON_COLORS.red,
  '--tron-bg-deep': TRON_COLORS.bgDeep,
  '--tron-bg-dark': TRON_COLORS.bgDark,
  '--tron-bg-slate': TRON_COLORS.bgSlate,
} as const

// ============================================
// COLOR MODE PRESETS
// ============================================

export type TronColorMode = 'safe' | 'alert' | 'danger'

export const TRON_MODE_COLORS = {
  safe: {
    primary: TRON_COLORS.cyan, // Bright cyan for grid - maximum visibility
    secondary: TRON_COLORS.blue, // Deep neon blue for accents
    glow: TRON_COLORS.cyanBright, // Bright cyan glow for scanline
  },
  alert: {
    primary: TRON_COLORS.yellow,
    secondary: TRON_COLORS.orange,
    glow: TRON_COLORS.yellowBright,
  },
  danger: {
    primary: TRON_COLORS.red,
    secondary: TRON_COLORS.orange,
    glow: TRON_COLORS.red,
  },
} as const

export const TRON_MODE_THREE_COLORS = {
  safe: {
    primary: TRON_THREE_COLORS.cyan, // Bright cyan for grid - maximum visibility
    secondary: TRON_THREE_COLORS.blue, // Deep neon blue for accents
    glow: TRON_THREE_COLORS.cyanBright, // Bright cyan glow for scanline
  },
  alert: {
    primary: TRON_THREE_COLORS.yellow,
    secondary: TRON_THREE_COLORS.orange,
    glow: TRON_THREE_COLORS.yellowBright,
  },
  danger: {
    primary: TRON_THREE_COLORS.red,
    secondary: TRON_THREE_COLORS.orange,
    glow: TRON_THREE_COLORS.red,
  },
} as const
