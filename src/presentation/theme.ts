import { ColorId } from '../core/types';

export interface ColorDef {
  primary: number;
  border: number;
  highlight: number;
  symbolColor: number;
  symbol: 'circle' | 'diamond' | 'triangle' | 'square' | 'cross' | 'shield';
}

export const TASTE_COLORS: Record<string, ColorDef> = {
  yellow: {
    primary: 0xf59e0b,
    border: 0xd97706,
    highlight: 0xfde68a,
    symbolColor: 0x78350f,
    symbol: 'circle',
  },
  blue: {
    primary: 0x3b82f6,
    border: 0x2563eb,
    highlight: 0xbfdbfe,
    symbolColor: 0x1e3a8a,
    symbol: 'diamond',
  },
  red: {
    primary: 0xef4444,
    border: 0xdc2626,
    highlight: 0xfecaca,
    symbolColor: 0x7f1d1d,
    symbol: 'triangle',
  },
  green: {
    primary: 0x10b981,
    border: 0x059669,
    highlight: 0xa7f3d0,
    symbolColor: 0x064e3b,
    symbol: 'square',
  },
  purple: {
    primary: 0x8b5cf6,
    border: 0x7c3aed,
    highlight: 0xddd6fe,
    symbolColor: 0x4c1d95,
    symbol: 'cross',
  },
  obstacle: {
    primary: 0x64748b,
    border: 0x475569,
    highlight: 0x94a3b8,
    symbolColor: 0x0f172a,
    symbol: 'shield',
  },
  mystery: {
    primary: 0x334155,
    border: 0x1e293b,
    highlight: 0x475569,
    symbolColor: 0x94a3b8,
    symbol: 'circle',
  },
};

export const PRESENTATION_LAYOUT = {
  logicalWidth: 540,
  logicalHeight: 960,
  boardBounds: {
    x: 20,
    y: 70,
    width: 500,
    height: 440,
  },
  trayBounds: {
    x: 20,
    y: 530,
    width: 500,
    height: 90,
  },
  queueBounds: {
    x: 20,
    y: 640,
    width: 500,
    height: 290,
  },
  cardBackground: 0x141b26,
  cardBorder: 0x1e293b,
  darkSurface: 0x0c1017,
  goldKey: 0xfbbf24,
  padlockBody: 0xd97706,
  padlockShackle: 0xcbd5e1,
};

export function getColorDef(color: ColorId, isObstacle = false): ColorDef {
  if (isObstacle) return TASTE_COLORS.obstacle;
  return TASTE_COLORS[color] ?? TASTE_COLORS.yellow;
}
