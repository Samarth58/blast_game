/**
 * Design tokens converted from Stitch "Sand Clear" Tailwind config.
 * Single source of truth for colors, spacing, radii, typography, and motion.
 */

export const COLORS = {
  // Environment & Board
  skyTop: { num: 0x8ec5fc, hex: '#8EC5FC' },
  skyBottom: { num: 0xdce9fa, hex: '#DCE9FA' },
  lowerTable: { num: 0x7f8bb5, hex: '#7F8BB5' },
  conveyorBody: { num: 0xd5dfed, hex: '#D5DFED' },
  conveyorRim: { num: 0x8b9bb4, hex: '#8B9BB4' },
  conveyorTrack: { num: 0x5b687d, hex: '#5B687D' },
  sandCavity: { num: 0x3d4048, hex: '#3D4048' },
  sandFrame: { num: 0xf4f7fb, hex: '#F4F7FB' },
  tileCell: { num: 0xe9f1fc, hex: '#E9F1FC' },
  tileBorder: { num: 0xc3d5ee, hex: '#C3D5EE' },

  // HUD & Accents
  goldCoin: { num: 0xf5b700, hex: '#F5B700' },
  goldCoinDeep: { num: 0xb87e00, hex: '#B87E00' },
  heartRed: { num: 0xef4444, hex: '#EF4444' },
  heartRedDeep: { num: 0xb91c1c, hex: '#B91C1C' },
  bucketRed: { num: 0xf03e3e, hex: '#F03E3E' },
  bucketRedDeep: { num: 0xb51e1e, hex: '#B51E1E' },
  actionGreen: { num: 0x22c55e, hex: '#22C55E' },
  actionGreenDeep: { num: 0x15803d, hex: '#15803D' },

  // Semantic Light Surface Tokens
  primary: { num: 0x0c69a8, hex: '#0C69A8' },
  onPrimary: { num: 0xffffff, hex: '#FFFFFF' },
  primaryContainer: { num: 0x1d9bf0, hex: '#1D9BF0' },
  secondary: { num: 0x5b687d, hex: '#5B687D' },
  tertiary: { num: 0x15803d, hex: '#15803D' },
  onTertiary: { num: 0xffffff, hex: '#FFFFFF' },
  onWarning: { num: 0x1e293b, hex: '#1E293B' },

  surface: { num: 0xdce9fa, hex: '#DCE9FA' },
  surfaceLowest: { num: 0xffffff, hex: '#FFFFFF' },
  surfaceLow: { num: 0xeff5fd, hex: '#EFF5FD' },
  onSurface: { num: 0x1e293b, hex: '#1E293B' },
  onSurfaceVariant: { num: 0x475569, hex: '#475569' },
  inverseSurface: { num: 0x1e293b, hex: '#1E293B' },
  inverseOnSurface: { num: 0xf8fafc, hex: '#F8FAFC' },

  // Logo Gradients & Strokes
  logoSandTop: { num: 0xfde047, hex: '#FDE047' },
  logoSandBottom: { num: 0xd97706, hex: '#D97706' },
  logoSandStroke: { num: 0x92400e, hex: '#92400E' },
  logoStarfish: { num: 0xfef08a, hex: '#FEF08A' },
  logoYellowTop: { num: 0xfef9c3, hex: '#FEF9C3' },
  logoYellowMid: { num: 0xfde047, hex: '#FDE047' },
  logoYellowBot: { num: 0xf59e0b, hex: '#F59E0B' },
  logoYellowStroke: { num: 0x78350f, hex: '#78350F' },
  logoCyanTop: { num: 0xe0f2fe, hex: '#E0F2FE' },
  logoCyanMid: { num: 0x38bdf8, hex: '#38BDF8' },
  logoCyanBot: { num: 0x0284c7, hex: '#0284C7' },
  logoCyanStroke: { num: 0x0c4a6e, hex: '#0C4A6E' },
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  pageMargin: 16,
} as const;

export const RADII = {
  sm: 6,
  default: 12,
  md: 16,
  lg: 20,
  xl: 24,
  full: 9999,
} as const;

export const FONTS = {
  display: 'Boogaloo',
  headline: 'Boogaloo',
  title: 'Capriola',
  body: 'Capriola',
  label: 'Capriola',
  mono: 'Source Code Pro',
} as const;

export const TYPE_SCALE = {
  headlineLgMobile: { fontFamily: FONTS.headline, fontSize: 28, lineHeight: 32, letterSpacing: 0, fontWeight: '400' as const },
  headlineMd: { fontFamily: FONTS.headline, fontSize: 24, lineHeight: 28, letterSpacing: 0, fontWeight: '400' as const },
  titleMd: { fontFamily: FONTS.title, fontSize: 18, lineHeight: 24, letterSpacing: 0, fontWeight: '400' as const },
  labelLg: { fontFamily: FONTS.label, fontSize: 16, lineHeight: 20, letterSpacing: 0.25, fontWeight: '400' as const },
  labelMd: { fontFamily: FONTS.label, fontSize: 13, lineHeight: 16, letterSpacing: 0.25, fontWeight: '400' as const },
  monoSm: { fontFamily: FONTS.mono, fontSize: 13, lineHeight: 16, letterSpacing: 0, fontWeight: '700' as const },
  monoMd: { fontFamily: FONTS.mono, fontSize: 18, lineHeight: 24, letterSpacing: 0, fontWeight: '700' as const },
} as const;

export const MOTION = {
  buttonPressSec: 0.09,
  bucketSelectSec: 0.15,
  sandPourSec: 0.3,
  bucketSelectBezier: [0.2, 0.8, 0.2, 1] as const,
} as const;

export const LOGICAL_SIZE = {
  width: 540,
  height: 960,
} as const;

/**
 * Ensures all three bundled fonts are loaded before any Pixi Text is created.
 */
export async function loadUiFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  await Promise.allSettled([
    document.fonts.load('400 28px "Boogaloo"'),
    document.fonts.load('400 16px "Capriola"'),
    document.fonts.load('700 13px "Source Code Pro"'),
    document.fonts.load('600 13px "Source Code Pro"'),
  ]);
}

/**
 * Returns crisp text resolution capped between 1 and 3.
 */
export function getCrispTextResolution(): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return Math.min(3, Math.max(1, dpr));
}
