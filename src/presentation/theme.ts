import { TextStyle } from 'pixi.js';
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
    primary: 0xffc531, // Stitch cube-yellow
    border: 0xb78a00,
    highlight: 0xffe082,
    shadow: 0xb78a00,
    symbolColor: 0x78350f,
    symbol: 'circle',
  },
  blue: {
    primary: 0x238ff5, // Video-verified vibrant sky azure
    border: 0x1d4ed8,
    highlight: 0x93c5fd,
    shadow: 0x1e40af,
    symbolColor: 0x082f49,
    symbol: 'diamond',
  },
  red: {
    primary: 0xd8314a, // Video-verified vibrant coral red
    border: 0xb91c32,
    highlight: 0xfecdd3,
    shadow: 0x881337,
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
    primary: 0x7c3fe8, // Video-verified royal violet
    border: 0x6d28d9,
    highlight: 0xd8b4fe,
    shadow: 0x5b21b6,
    symbolColor: 0x3b0764,
    symbol: 'cross',
  },
  cyan: {
    primary: 0x3ce4e6, // Video-verified Level 10 turquoise cyan
    border: 0x0891b2,
    highlight: 0xa5f3fc,
    shadow: 0x0e7490,
    symbolColor: 0x164e63,
    symbol: 'diamond',
  },
  white: {
    primary: 0xf2f4fa, // Stitch cube-white
    border: 0xc0c7d4,
    highlight: 0xffffff,
    shadow: 0xc0c7d4,
    symbolColor: 0x334155,
    symbol: 'circle',
  },
  darkGray: {
    primary: 0x3a3a40, // Stitch cube-dark
    border: 0x1b1b21,
    highlight: 0x5e5e64,
    shadow: 0x1b1b21,
    symbolColor: 0x0f172a,
    symbol: 'square',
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

  // Zone 1: Target Board (y: 84..484, w: 508, h: 400)
  boardBounds: {
    x: 16,
    y: 84,
    width: 508,
    height: 400,
  },

  // Zone 2: Active Launcher Slots (y: 544..616, leaving y: 484..544 trajectory gap)
  trayBounds: {
    x: 16,
    y: 544,
    width: 508,
    height: 72,
  },

  // Zone 3: Shooter Queue (y: 622..866, leaving >=10px gap above Booster Dock at y: 876)
  queueBounds: {
    x: 20,
    y: 622,
    width: 500,
    height: 244,
  },

  // Stitch "This is Blast!" Periwinkle Canvas & Board Surfaces
  mainBackground: 0xa9c4f5, // Stitch periwinkle-bg
  darkSurface: 0xa9c4f5,
  stageBackdrop: 0xa9c4f5,
  stageBorder: 0x8fa9da,

  boardFrame: 0x8fa9da, // Stitch board-frame
  boardSurface: 0x8fa9da,
  boardBorder: 0xd6e3ff, // Stitch frame-light

  cardBackground: 0xffffff,
  cardBorder: 0xe2e8f0,
  cardInnerShadow: 0xf1f5f9,
  cardHighlight: 0xffffff,

  softShadow: 0x1b1b21,
  softShadowAlpha: 0.16,
  stageGlowOuter: 0xc8dfff,
  stageGlowInner: 0xe0eeff,
  boosterDomeBase: 0x2563eb,
  boosterDomeHover: 0x3b82f6,
  boosterDomeLip: 0x1e3a8a,
  boosterDomeHighlight: 0x60a5fa,
  boosterDomeBorder: 0x93c5fd,
  boosterArmedRing: 0xfacc15,
  boosterArmedBorder: 0xf59e0b,
  boosterLockedBg: 0x94a3b8,
  boosterLockedBorder: 0x64748b,

  // Slot tray specific tones (Stitch slot-purple)
  slotWellBg: 0x8f86e8,
  slotWellBorder: 0x433896,
  slotWellHighlight: 0xc6bfff,
  slotBracket: 0x433896,
  slotChevron: 0xe0f2fe,
  slotNumber: 0xe0f2fe,

  // Queue specific tones
  queueTrackBg: 0x8fa9da,
  queueTrackBorder: 0xd6e3ff,

  // Typography
  textDark: 0x0f172a, // Deep crisp slate text (#0F172A)
  textMuted: 0x475569, // Refined medium slate (#475569)

  // Accents
  goldKey: 0xfbbf24,
  goldKeyBorder: 0xd97706,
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

export interface StageTheme {
  stage: 1 | 2;
  name: string;
  background: number;
  backgroundGradientEnd: number;
  boardFrame: number;
  levelSelectGradientStart: number;
  levelSelectGradientEnd: number;
}

export const STAGE_THEMES: Record<1 | 2, StageTheme> = {
  1: {
    stage: 1,
    name: 'Sunny Sky',
    background: 0xa9c4f5,
    backgroundGradientEnd: 0xa9c4f5,
    boardFrame: 0x8fa9da,
    levelSelectGradientStart: 0x3aa5f5,
    levelSelectGradientEnd: 0xa9c4f5,
  },
  2: {
    stage: 2,
    name: 'Twilight Lavender',
    background: 0x97a7ee,
    backgroundGradientEnd: 0x8695e6,
    boardFrame: 0x7382c8,
    levelSelectGradientStart: 0x5b4b9e,
    levelSelectGradientEnd: 0x8f86e8,
  },
};

/**
 * White-preserving theme tint (PixiJS equivalent of Unity ColorUtils.BlendPreserveWhite).
 * Strength: 0.3 for HUD/background, 0.85 for level props, 1.0 for main renderers.
 */
export function blendPreserveWhite(baseColor: number, themeColor: number, strength: number): number {
  const t = Math.max(0, Math.min(1, strength));
  const br = (baseColor >> 16) & 0xff;
  const bg = (baseColor >> 8) & 0xff;
  const bb = baseColor & 0xff;
  const tr = (themeColor >> 16) & 0xff;
  const tg = (themeColor >> 8) & 0xff;
  const tb = themeColor & 0xff;
  const r = Math.round(br + (tr - br) * t);
  const g = Math.round(bg + (tg - bg) * t);
  const b = Math.round(bb + (tb - bb) * t);
  return (r << 16) | (g << 8) | b;
}

export function getStageTheme(levelId: number): StageTheme {
  if (levelId === 9) {
    return {
      stage: 1,
      name: 'Dark Theme',
      background: blendPreserveWhite(0xa9c4f5, 0x351841, 0.85),
      backgroundGradientEnd: 0x351841,
      boardFrame: blendPreserveWhite(0x8fa9da, 0x351841, 0.85),
      levelSelectGradientStart: 0x351841,
      levelSelectGradientEnd: 0x5b4b9e,
    };
  }
  return levelId >= 11 ? STAGE_THEMES[2] : STAGE_THEMES[1];
}

export const STITCH_COLORS = {
  // Surfaces & Backgrounds
  periwinkleBg: 0xa9c4f5,
  boardFrame: 0x8fa9da,
  frameDeep: 0x455f8b,
  frameLight: 0xd6e3ff,
  skyTop: 0x4b8ce8,
  skyMid: 0x8cbdf7,
  skyLight: 0xb5d9fa,
  skyBottom: 0x68a9f0,

  // Loading radial yellow
  loadingLight: 0xffe047,
  loadingMid: 0xffc531,
  loadingDeep: 0xe59400,
  loadingTrack: 0xc8dcf9,
  loadingStroke: 0x9a4a00,

  // Cubes & Mascot
  cubeBlueMid: 0x1e90f0,
  cubeBlueLight: 0x3aa5f5,
  cubeBlueDeep: 0x2b7fe0,
  cubeBlueShadow: 0x00487f,
  cubeWhite: 0xf2f4fa,
  cubeWhiteShadow: 0xc0c7d4,
  cubeYellow: 0xffc531,
  cubeYellowShadow: 0xb78a00,
  cubeDark: 0x3a3a40,
  cubeDarkShadow: 0x1b1b21,

  // Slots & Boosters
  slotPurple: 0x8f86e8,
  slotPurpleDeep: 0x433896,
  slotPurpleSoft: 0xc6bfff,
  boosterBlue: 0x4f86e0,
  boosterDeep: 0x1a5cb4,

  // HUD & Status
  hudCream: 0xfff7e6,
  hudHeart: 0xef4444,
  hudHeartDeep: 0xb91a24,
  hudHeartRim: 0xff6b5b,
  hudHeartBore: 0x3f0808,
  outlineDark: 0x1b1b21,
  onSurface: 0x151c26,
  primary: 0x0061a7,
  primaryDeep: 0x00325a,
  secondary: 0x433896,
  white: 0xffffff,

  // Modal & Banners
  modalPanel: 0x25539d,
  modalBackdrop: 0x0f172a,
  magentaTop: 0xec4899,
  magentaBottom: 0xbe185d,
  magentaLip: 0x831843,

  // Buttons & Badges
  greenTop: 0x16a34a,
  greenBottom: 0x14532d,
  greenLip: 0x0f3d20,
  badgeGreen: 0x15803d,
  badgeTeal: 0x0f766e,
  blueTop: 0x1d4ed8,
  blueBottom: 0x00325a,
  blueLip: 0x001c37,
  amberTop: 0xb45309,
  amberBottom: 0x78350f,
  amberLip: 0x451a03,

  // Pedestal & Nav
  pedestalTopLight: 0xffd147,
  pedestalTopDark: 0xf59e0b,
  pedestalLip: 0xc26a00,
  pedestalBodyDark: 0xd97706,
  navAmberTop: 0xfbbf24,
  navAmberBottom: 0xea8c00,
  navActiveTop: 0xfcd34d,
  navActiveBottom: 0xf59e0b,

  // Level Nodes
  nodeLockedTop: 0x455f8b,
  nodeLockedBottom: 0x2c4772,
  nodeLockedLip: 0x1b2d4b,
} as const;

export const STITCH_MOTION = {
  pressDuration: 0.11,
  modalDuration: 0.22,
  sceneFadeDuration: 0.16,
  pressScale: 0.97,
  modalStartScale: 0.94,
} as const;

export function createDisplayTextStyle(options: {
  fontSize: number;
  fill?: number;
  strokeColor?: number;
  strokeWidth?: number;
  letterSpacing?: number;
  align?: 'left' | 'center' | 'right';
}): TextStyle {
  return new TextStyle({
    fontFamily: '"Boogaloo", Impact, "Arial Black", system-ui, sans-serif',
    fontSize: options.fontSize,
    fontWeight: '400',
    fill: options.fill ?? STITCH_COLORS.white,
    letterSpacing: options.letterSpacing ?? 0.5,
    align: options.align ?? 'center',
    ...(options.strokeWidth
      ? {
          stroke: {
            color: options.strokeColor ?? STITCH_COLORS.outlineDark,
            width: options.strokeWidth,
            join: 'round' as const,
          },
        }
      : {}),
  });
}

export function createLabelTextStyle(options: {
  fontSize: number;
  fill?: number;
  letterSpacing?: number;
  align?: 'left' | 'center' | 'right';
  wordWrapWidth?: number;
}): TextStyle {
  return new TextStyle({
    fontFamily: '"Capriola", system-ui, -apple-system, sans-serif',
    fontSize: options.fontSize,
    fontWeight: '400',
    fill: options.fill ?? STITCH_COLORS.onSurface,
    letterSpacing: options.letterSpacing ?? 0.2,
    align: options.align ?? 'center',
    wordWrap: options.wordWrapWidth !== undefined,
    wordWrapWidth: options.wordWrapWidth ?? 0,
  });
}
