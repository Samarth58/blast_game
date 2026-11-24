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

  // Surfaces & Materials
  darkSurface: 0x121526, // Rich midnight blue/slate game backdrop
  stageBackdrop: 0x181c30, // Elevated staging surface
  cardBackground: 0x1a2035, // Dimensional panel background
  cardBorder: 0x2d3756, // Subtle beveled panel border
  cardInnerShadow: 0x101424, // Inset depth tone
  cardHighlight: 0x3b4668, // Top edge rim light

  // Slot tray specific tones
  slotWellBg: 0x141829,
  slotWellBorder: 0x252c46,
  slotWellHighlight: 0x364064,

  // Queue specific tones
  queueTrackBg: 0x15192c,
  queueTrackBorder: 0x262e49,

  // Accents
  goldKey: 0xfbbf24,
  goldKeyBorder: 0xb45309,
  goldKeyHighlight: 0xfef08a,

  padlockBody: 0xf59e0b,
  padlockBorder: 0xb45309,
  padlockShackle: 0xe2e8f0,
  padlockShackleShadow: 0x94a3b8,
};

export function getColorDef(color: ColorId, isObstacle = false): ColorDef {
  if (isObstacle) return TASTE_COLORS.obstacle;
  return TASTE_COLORS[color] ?? TASTE_COLORS.yellow;
}
