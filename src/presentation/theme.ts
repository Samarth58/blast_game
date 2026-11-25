import { ColorId } from '../core/types';

export interface ColorDef {
  primary: number;
  border: number;
  highlight: number;
  shadow: number;
  symbolColor: number;
  symbol: 'circle' | 'diamond' | 'triangle' | 'square' | 'cross' | 'shield';
}

/**
 * Vibrant, juicy casual game color harmonies with tactile highlights and shadows.
 * Meets WCAG AA contrast standards for accessibility with clear colorblind symbols.
 */
export const TASTE_COLORS: Record<string, ColorDef> = {
  yellow: {
    primary: 0xf59e0b,
    border: 0xd97706,
    highlight: 0xfef08a,
    shadow: 0xb45309,
    symbolColor: 0x78350f,
    symbol: 'circle',
  },
  blue: {
    primary: 0x0ea5e9,
    border: 0x0284c7,
    highlight: 0xbae6fd,
    shadow: 0x0369a1,
    symbolColor: 0x082f49,
    symbol: 'diamond',
  },
  red: {
    primary: 0xf43f5e,
    border: 0xe11d48,
    highlight: 0xfecdd3,
    shadow: 0x9f1239,
    symbolColor: 0x4c0519,
    symbol: 'triangle',
  },
  green: {
    primary: 0x10b981,
    border: 0x059669,
    highlight: 0xa7f3d0,
    shadow: 0x047857,
    symbolColor: 0x022c22,
    symbol: 'square',
  },
  purple: {
    primary: 0xa855f7,
    border: 0x9333ea,
    highlight: 0xf3e8ff,
    shadow: 0x6b21a8,
    symbolColor: 0x3b0764,
    symbol: 'cross',
  },
  obstacle: {
    primary: 0x475569,
    border: 0x334155,
    highlight: 0x94a3b8,
    shadow: 0x1e293b,
    symbolColor: 0x0f172a,
    symbol: 'shield',
  },
  mystery: {
    primary: 0x3f3f46,
    border: 0x27272a,
    highlight: 0x71717a,
    shadow: 0x18181b,
    symbolColor: 0xfbbf24,
    symbol: 'circle',
  },
};

/**
 * Geometric layout bounds and surface materials for the 540x960 viewport.
 * Light theme: warm off-white canvas, crisp white board, soft ivory staging panels,
 * realistic subtle warm shadows, and dark charcoal text.
 */
export const PRESENTATION_LAYOUT = {
  logicalWidth: 540,
  logicalHeight: 960,

  // Zone 1: Target Board
  boardBounds: {
    x: 20,
    y: 70,
    width: 500,
    height: 440,
  },

  // Zone 2: Active Launcher Slots
  trayBounds: {
    x: 20,
    y: 530,
    width: 500,
    height: 90,
  },

  // Zone 3: Shooter Queue
  queueBounds: {
    x: 20,
    y: 640,
    width: 500,
    height: 290,
  },

  // Light Theme Surfaces & Materials
  mainBackground: 0xf5f3ed, // Warm off-white main background (#F5F3ED)
  darkSurface: 0xf5f3ed, // Backwards-compatible alias for main canvas (#F5F3ED)
  stageBackdrop: 0xefece3, // Slightly darker neutral for stage edge (#EFECE3)
  stageBorder: 0xdcd6cb, // Subtle warm grey stage border (#DCD6CB)

  boardFrame: 0xfaf8f3, // Soft ivory panel for board backing (#FAF8F3)
  boardSurface: 0xffffff, // Pure crisp white board grid surface (#FFFFFF)
  boardBorder: 0xddd8ce, // Subtle warm grey board border (#DDD8CE)

  cardBackground: 0xfaf8f3, // Soft ivory panel background (#FAF8F3)
  cardBorder: 0xe2ddd4, // Subtle warm grey panel border (#E2DDD4)
  cardInnerShadow: 0xe5e0d5, // Inset depth tone
  cardHighlight: 0xffffff, // Top edge white rim light (#FFFFFF)

  softShadow: 0x8a8475, // Soft realistic warm shadow tint
  softShadowAlpha: 0.14, // Subtle shadow alpha (avoids heavy dark shadows)

  // Slot tray specific tones
  slotWellBg: 0xebe7de, // Soft sunken grey recessed socket (#EBE7DE)
  slotWellBorder: 0xd8d2c5, // Muted socket rim (#D8D2C5)
  slotWellHighlight: 0xffffff, // White lip highlight
  slotBracket: 0x9ca3af, // Muted alignment bracket
  slotChevron: 0x9ca3af, // Muted upward launch chevron
  slotNumber: 0x374151, // Dark charcoal slot numeral (#374151)

  // Queue specific tones
  queueTrackBg: 0xebe7de, // Soft sunken grey conveyor lane (#EBE7DE)
  queueTrackBorder: 0xd8d2c5, // Muted track border (#D8D2C5)

  // Typography
  textDark: 0x1e232a, // Dark charcoal text (#1E232A)
  textMuted: 0x4b5563, // Medium charcoal/slate (#4B5563)

  // Accents
  goldKey: 0xfbbf24,
  goldKeyBorder: 0xb45309,
  goldKeyHighlight: 0xfef08a,

  padlockBody: 0xf59e0b,
  padlockBorder: 0xb45309,
  padlockShackle: 0xe2e8f0,
  padlockShackleShadow: 0xa8a29e,
};

export function getColorDef(color: ColorId, isObstacle = false): ColorDef {
  if (isObstacle) return TASTE_COLORS.obstacle;
  return TASTE_COLORS[color] ?? TASTE_COLORS.yellow;
}
