import { Container, Graphics } from 'pixi.js';
import { STITCH_COLORS } from '../theme';

export type MascotMood = 'loading' | 'happy' | 'sad';

export interface StitchMascotOptions {
  mood: MascotMood;
  scale?: number;
}

/**
 * Reusable 3D Blast Mascot artwork matching the Stitch designs:
 * - 'loading': Large red 3D cannon turret above glossy eyes, rosy cheeks, open happy smile
 * - 'happy': Yellow cube mascot body with red cannon turret hat, bright eyes, happy smile
 * - 'sad': Yellow cube mascot body with red cannon turret hat, teardrops, sad frown
 */
export class StitchMascot extends Container {
  constructor(options: StitchMascotOptions) {
    super();

    if (options.mood === 'loading') {
      this.buildLoadingFace();
    } else {
      this.buildCubeMascot(options.mood === 'sad');
    }

    if (options.scale !== undefined) {
      this.scale.set(options.scale);
    }
  }

  private buildLoadingFace(): void {
    const g = new Graphics();

    // Red 3D Cannon Turret
    g.circle(0, -68, 96);
    g.fill({ color: 0x783200, alpha: 0.25 });
    g.circle(0, -76, 94);
    g.fill({ color: STITCH_COLORS.hudHeartDeep });
    g.circle(0, -80, 88);
    g.fill({ color: STITCH_COLORS.hudHeart });
    g.circle(-16, -104, 52);
    g.fill({ color: STITCH_COLORS.hudHeartRim, alpha: 0.55 });

    // Cannon bore
    g.circle(0, -78, 54);
    g.fill({ color: STITCH_COLORS.hudHeartBore });
    g.circle(0, -74, 42);
    g.fill({ color: 0x7f1d1d, alpha: 0.55 });

    // Rosy cheek blushes
    g.ellipse(-68, 64, 24, 14);
    g.ellipse(68, 64, 24, 14);
    g.fill({ color: 0xea580c, alpha: 0.24 });

    // Glossy dark eyes
    g.ellipse(-44, 38, 22, 30);
    g.ellipse(44, 38, 22, 30);
    g.fill({ color: 0x09090b });
    g.ellipse(-44, 32, 16, 20);
    g.ellipse(44, 32, 16, 20);
    g.fill({ color: STITCH_COLORS.cubeDark });

    // Eye highlights
    g.ellipse(-52, 22, 7, 9);
    g.ellipse(36, 22, 7, 9);
    g.fill({ color: STITCH_COLORS.white, alpha: 0.9 });

    // Happy open smile
    g.moveTo(-42, 82);
    g.lineTo(42, 82);
    g.bezierCurveTo(42, 128, -42, 128, -42, 82);
    g.closePath();
    g.fill({ color: STITCH_COLORS.hudHeartDeep });
    g.moveTo(-44, 82);
    g.lineTo(44, 82);
    g.stroke({ width: 4, color: STITCH_COLORS.outlineDark, cap: 'round' });

    // Tongue
    g.ellipse(0, 108, 22, 11);
    g.fill({ color: STITCH_COLORS.hudHeart });

    this.addChild(g);
  }

  private buildCubeMascot(isSad: boolean): void {
    const g = new Graphics();

    // Yellow Cube Body with soft bottom shadow
    g.roundRect(-56, -34, 112, 96, 20);
    g.fill({ color: STITCH_COLORS.cubeYellowShadow });
    g.roundRect(-56, -40, 112, 94, 20);
    g.fill({ color: STITCH_COLORS.cubeYellow });
    g.roundRect(-48, -36, 96, 10, 5);
    g.fill({ color: STITCH_COLORS.loadingLight, alpha: 0.7 });

    // Red Cannon Turret Hat on top
    g.ellipse(0, -48, 34, 22);
    g.fill({ color: STITCH_COLORS.hudHeartDeep });
    g.ellipse(0, -48, 34, 22);
    g.stroke({ width: 4, color: STITCH_COLORS.hudHeart });
    g.circle(0, -48, 14);
    g.fill({ color: STITCH_COLORS.outlineDark });

    // Eyes
    g.ellipse(-20, -2, 8, 10);
    g.ellipse(20, -2, 8, 10);
    g.fill({ color: STITCH_COLORS.outlineDark });

    // Eye highlights
    g.circle(-22, -6, 3);
    g.circle(18, -6, 3);
    g.fill({ color: STITCH_COLORS.white });

    if (isSad) {
      // Teardrops
      g.circle(-28, 10, 5);
      g.circle(28, 10, 5);
      g.fill({ color: STITCH_COLORS.cubeBlueLight });

      // Frown arc
      g.arc(0, 26, 13, Math.PI * 1.15, Math.PI * 1.85, false);
      g.stroke({ width: 4, color: STITCH_COLORS.outlineDark, cap: 'round' });
    } else {
      // Happy smile
      g.moveTo(-14, 16);
      g.lineTo(14, 16);
      g.bezierCurveTo(14, 32, -14, 32, -14, 16);
      g.closePath();
      g.fill({ color: STITCH_COLORS.hudHeartDeep });
    }

    this.addChild(g);
  }
}
