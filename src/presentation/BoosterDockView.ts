import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { ActiveBoosterId, BOOSTER_DEFINITIONS } from '../config/boosterConfig';
import { PRESENTATION_LAYOUT } from './theme';

export interface BoosterSlotState {
  id: ActiveBoosterId;
  unlocked: boolean;
  count: number;
  usedThisLevel: number;
  maxUsesPerLevel: number;
  armed?: boolean;
}

export interface BoosterDockViewOptions {
  boosters: BoosterSlotState[];
  onTriggerBooster: (id: ActiveBoosterId) => void;
}

/**
 * Circular Booster Dock matching the original mobile reference:
 * Rounded blue pill bar at the bottom containing circular Magnet, Hammer, and Wand buttons
 * with count badges (or '+' buy badge when 0) and active-targeting highlight.
 */
export class BoosterDockView extends Container {
  private buttons = new Map<ActiveBoosterId, Container>();
  private onTriggerBooster: (id: ActiveBoosterId) => void;
  private dockWidth = 280;
  private dockHeight = 68;

  constructor(options: BoosterDockViewOptions) {
    super();
    this.label = 'boosterDock';
    this.onTriggerBooster = options.onTriggerBooster;

    const w = PRESENTATION_LAYOUT.logicalWidth;
    const dockY = 876; // y: 876..944, height 68, 14px below queue row 3 (810..862)
    this.x = Math.floor((w - this.dockWidth) / 2);
    this.y = dockY;

    this.renderBoosters(options.boosters);
  }

  public updateBoosters(boosters: BoosterSlotState[]): void {
    this.removeChildren();
    this.buttons.clear();
    this.renderBoosters(boosters);
  }

  private renderBoosters(boosters: BoosterSlotState[]): void {
    const totalSlots = boosters.length === 3 ? 4 : boosters.length;
    const btnSize = 56;
    const gap = 22;
    const padX = 24;
    this.dockWidth = padX * 2 + totalSlots * btnSize + Math.max(0, totalSlots - 1) * gap;
    const w = PRESENTATION_LAYOUT.logicalWidth;
    this.x = Math.floor((w - this.dockWidth) / 2);

    // 1. Soft shadow & rounded blue pill dock
    const bg = new Graphics();
    bg.roundRect(0, 4, this.dockWidth, this.dockHeight, this.dockHeight / 2);
    bg.fill({ color: PRESENTATION_LAYOUT.softShadow, alpha: 0.22 });

    bg.roundRect(0, 0, this.dockWidth, this.dockHeight, this.dockHeight / 2);
    bg.fill({ color: 0x5b8ce8 });
    bg.stroke({ width: 2.5, color: 0x93c5fd });

    // Top inner highlight
    bg.roundRect(14, 3, this.dockWidth - 28, 12, 6);
    bg.fill({ color: 0xffffff, alpha: 0.22 });
    this.addChild(bg);

    // 2. Circular booster buttons
    boosters.forEach((b, idx) => {
      const btn = this.createCircularButton(b, btnSize);
      btn.x = padX + idx * (btnSize + gap) + btnSize / 2;
      btn.y = Math.floor((this.dockHeight - btnSize) / 2) + btnSize / 2;
      btn.pivot.set(btnSize / 2, btnSize / 2);
      this.buttons.set(b.id, btn);
      this.addChild(btn);
    });

    // 3. 4th Jack-in-the-box visual slot (non-interactive until mechanic is verified)
    if (boosters.length === 3) {
      const r = btnSize / 2;
      const jackBtn = new Container();
      jackBtn.label = 'booster_jackbox_locked';
      jackBtn.eventMode = 'none';
      const g = new Graphics();
      g.circle(r, r + 3, r);
      g.fill({ color: PRESENTATION_LAYOUT.boosterDomeLip, alpha: 0.32 });
      g.circle(r, r, r);
      g.fill({ color: PRESENTATION_LAYOUT.boosterLockedBg });
      g.roundRect(r - 10, r - 8, 20, 18, 4);
      g.fill({ color: 0x94a3b8 });
      g.stroke({ width: 2, color: 0x475569 });
      jackBtn.addChild(g);
      jackBtn.x = padX + 3 * (btnSize + gap) + r;
      jackBtn.y = Math.floor((this.dockHeight - btnSize) / 2) + r;
      jackBtn.pivot.set(r, r);
      this.addChild(jackBtn);
    }
  }

  private createCircularButton(state: BoosterSlotState, size: number): Container {
    const btn = new Container();
    btn.label = `booster_${state.id}`;
    const r = size / 2;
    const limitReached = state.usedThisLevel >= state.maxUsesPerLevel;
    const interactive = state.unlocked && !limitReached;

    btn.eventMode = interactive ? 'static' : 'none';
    btn.cursor = interactive ? 'pointer' : 'default';

    const circleBg = new Graphics();
    const drawCircle = (hover = false) => {
      circleBg.clear();
      // Drop shadow + 3D bottom lip
      circleBg.circle(r, r + 3, r);
      circleBg.fill({ color: PRESENTATION_LAYOUT.boosterDomeLip, alpha: state.unlocked ? 0.85 : 0.32 });

      // Armed ring
      if (state.armed) {
        circleBg.circle(r, r, r + 4);
        circleBg.stroke({ width: 3, color: PRESENTATION_LAYOUT.boosterArmedRing });
      }

      // Main booster dome
      circleBg.circle(r, r, r);
      circleBg.fill({
        color: !state.unlocked
          ? PRESENTATION_LAYOUT.boosterLockedBg
          : hover
            ? PRESENTATION_LAYOUT.boosterDomeHover
            : PRESENTATION_LAYOUT.boosterDomeBase,
      });
      if (state.unlocked) {
        circleBg.ellipse(r, r * 0.48, r * 0.68, r * 0.32);
        circleBg.fill({ color: PRESENTATION_LAYOUT.boosterDomeHighlight, alpha: 0.48 });
        circleBg.ellipse(r, r * 0.36, r * 0.46, r * 0.16);
        circleBg.fill({ color: 0xffffff, alpha: 0.45 });
      }
      circleBg.stroke({
        width: 2.0,
        color: state.armed
          ? PRESENTATION_LAYOUT.boosterArmedBorder
          : state.unlocked
            ? PRESENTATION_LAYOUT.boosterDomeBorder
            : PRESENTATION_LAYOUT.boosterLockedBorder,
      });
    };
    drawCircle(false);
    btn.addChild(circleBg);

    // Vector booster icon
    const icon = this.drawBoosterIcon(state.id, r, state.unlocked);
    icon.alpha = state.unlocked && !limitReached ? 1 : 0.5;
    btn.addChild(icon);

    // Count or '+' or lock badge at bottom-right
    if (state.unlocked) {
      const hasCharges = state.count > 0;
      const badgeR = 10;
      const bx = size - 6;
      const by = size - 6;

      const badgeGfx = new Graphics();
      badgeGfx.circle(bx, by, badgeR);
      badgeGfx.fill({ color: limitReached ? 0x64748b : hasCharges ? 0xef4444 : 0x22c55e });
      badgeGfx.stroke({ width: 1.5, color: 0xffffff });
      btn.addChild(badgeGfx);

      const badgeLabel = limitReached ? '0' : hasCharges ? `${state.count}` : '+';
      const badgeText = new Text({
        text: badgeLabel,
        style: new TextStyle({
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 11,
          fontWeight: '900',
          fill: 0xffffff,
        }),
      });
      badgeText.anchor.set(0.5);
      badgeText.x = bx;
      badgeText.y = by;
      btn.addChild(badgeText);
    } else {
      const def = BOOSTER_DEFINITIONS[state.id];
      const lockPill = new Graphics();
      lockPill.roundRect(r - 18, size - 13, 36, 14, 7);
      lockPill.fill({ color: 0x334155 });
      lockPill.stroke({ width: 1, color: 0x94a3b8 });
      btn.addChild(lockPill);

      const lockText = new Text({
        text: `L${def.unlockLevel}`,
        style: new TextStyle({
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 9,
          fontWeight: '800',
          fill: 0xf8fafc,
        }),
      });
      lockText.anchor.set(0.5);
      lockText.x = r;
      lockText.y = size - 6;
      btn.addChild(lockText);
    }

    if (interactive) {
      btn.on('pointerover', () => drawCircle(true));
      btn.on('pointerout', () => {
        drawCircle(false);
        btn.scale.set(1);
      });
      btn.on('pointerdown', () => {
        btn.scale.set(0.95);
      });
      btn.on('pointerup', () => {
        btn.scale.set(1);
        this.onTriggerBooster(state.id);
      });
      btn.on('pointerupoutside', () => {
        btn.scale.set(1);
      });
    }

    return btn;
  }

  private drawBoosterIcon(id: ActiveBoosterId, r: number, unlocked: boolean): Graphics {
    const g = new Graphics();
    const cx = r;
    const cy = r;

    if (!unlocked) {
      // Padlock silhouette
      g.arc(cx, cy - 4, 6, Math.PI, 0);
      g.stroke({ width: 2.5, color: 0x475569 });
      g.roundRect(cx - 8, cy - 3, 16, 13, 3);
      g.fill({ color: 0x475569 });
      return g;
    }

    if (id === 'magnet') {
      // U-shaped red magnet with silver tips
      g.arc(cx, cy - 1, 10, 0, Math.PI);
      g.stroke({ width: 5.5, color: 0xef4444 });
      g.rect(cx - 12.75, cy - 10, 5.5, 9);
      g.rect(cx + 7.25, cy - 10, 5.5, 9);
      g.fill({ color: 0xef4444 });
      g.rect(cx - 12.75, cy - 12, 5.5, 4);
      g.rect(cx + 7.25, cy - 12, 5.5, 4);
      g.fill({ color: 0xcbd5e1 });
    } else if (id === 'hammer') {
      // Mallet hammer tilted slightly
      g.rect(cx - 2, cy - 2, 4.5, 16);
      g.fill({ color: 0x0284c7 });
      g.roundRect(cx - 11, cy - 12, 22, 11, 3);
      g.fill({ color: 0x94a3b8 });
      g.stroke({ width: 1.5, color: 0x475569 });
      g.roundRect(cx - 8, cy - 10, 16, 4, 2);
      g.fill({ color: 0xe2e8f0, alpha: 0.7 });
    } else {
      // Magic Wand with star tip
      g.moveTo(cx - 10, cy + 10);
      g.lineTo(cx + 4, cy - 4);
      g.stroke({ width: 4, color: 0x0ea5e9 });
      // 4-point golden star at tip
      const sx = cx + 6;
      const sy = cy - 6;
      g.moveTo(sx, sy - 9);
      g.lineTo(sx + 2.5, sy - 2.5);
      g.lineTo(sx + 9, sy);
      g.lineTo(sx + 2.5, sy + 2.5);
      g.lineTo(sx, sy + 9);
      g.lineTo(sx - 2.5, sy + 2.5);
      g.lineTo(sx - 9, sy);
      g.lineTo(sx - 2.5, sy - 2.5);
      g.closePath();
      g.fill({ color: 0xfacc15 });
      g.stroke({ width: 1, color: 0xd97706 });
    }

    return g;
  }
}
