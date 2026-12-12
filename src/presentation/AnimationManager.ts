import { Container, Graphics } from 'pixi.js';
import { ColorId } from '../core/types';
import { GraphicAssets } from './GraphicAssets';

export interface Tween {
  id: string;
  target?: object | undefined;
  duration: number;
  elapsed: number;
  update: (progress: number) => void;
  onComplete?: (() => void) | undefined;
}

/**
 * Procedural animation engine for tactile casual game micro-interactions.
 * Powered by Emil Kowalski physics: snappy durations (<250ms), custom ease-out
 * curves, tactile spring pops, interruptible keyed tweens, and pooled tween objects.
 */
export class AnimationManager {
  private tweens: Tween[] = [];
  private tweenPool: Tween[] = [];
  private tweenIdCounter = 0;
  private fastMode =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.fastMode = mq.matches;
        mq.addEventListener?.('change', (evt) => {
          this.fastMode = evt.matches;
        });
      } catch {
        this.fastMode = false;
      }
    }
  }

  public setFastMode(enabled: boolean): void {
    this.fastMode = enabled;
  }

  public isFastMode(): boolean {
    return this.fastMode;
  }

  public getDurationScale(): number {
    return this.fastMode ? 0.45 : 1.0;
  }

  /**
   * Evaluates a 1D cubic-bezier curve (zero allocations).
   */
  public static cubicBezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
    if (t <= 0) return 0;
    if (t >= 1) return 1;

    // Newton-Raphson solve for parameter u where BezierX(u) == t
    let u = t;
    for (let i = 0; i < 4; i++) {
      const inv = 1 - u;
      const bx = 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u;
      const dbx = 3 * inv * inv * x1 + 6 * inv * u * (x2 - x1) + 3 * u * u * (1 - x2);
      if (Math.abs(dbx) < 1e-5) break;
      u = Math.max(0, Math.min(1, u - (bx - t) / dbx));
    }
    const inv = 1 - u;
    return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u;
  }

  /**
   * Emil Kowalski strong ease-out: cubic-bezier(0.23, 1, 0.32, 1).
   */
  public static easeOut(t: number): number {
    return AnimationManager.cubicBezier(0.23, 1, 0.32, 1, t);
  }

  /**
   * Emil Kowalski strong ease-in-out: cubic-bezier(0.77, 0, 0.175, 1).
   */
  public static easeInOut(t: number): number {
    return AnimationManager.cubicBezier(0.77, 0, 0.175, 1, t);
  }

  /**
   * Physical ease-in acceleration curve (reserved strictly for projectiles and gravity).
   */
  public static easeInQuad(t: number): number {
    const clamped = Math.max(0, Math.min(1, t));
    return clamped * clamped;
  }

  /**
   * Snappy cubic ease-out curve (approximating cubic-bezier(0.23, 1, 0.32, 1)).
   */
  public static easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }

  /**
   * Elastic overshoot ease-out for juicy tactile pops and bounces.
   */
  public static easeOutBack(t: number): number {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  /**
   * Cancels any active tweens bound to the given target object (for clean interruptibility).
   */
  public cancelTweensForTarget(target: object): void {
    let writeIdx = 0;
    for (let i = 0; i < this.tweens.length; i++) {
      const tw = this.tweens[i];
      if (tw.target === target) {
        tw.target = undefined;
        tw.onComplete = undefined;
        this.tweenPool.push(tw);
      } else {
        this.tweens[writeIdx++] = tw;
      }
    }
    this.tweens.length = writeIdx;
  }

  /**
   * Starts a generic pooled tween with progress 0 -> 1.
   */
  public addTween(
    durationSeconds: number,
    update: (progress: number) => void,
    onComplete?: () => void,
    target?: object
  ): string {
    if (target) {
      this.cancelTweensForTarget(target);
    }

    this.tweenIdCounter++;
    const id = `tw_${this.tweenIdCounter}`;
    const duration = Math.max(0.001, durationSeconds);

    const pooled = this.tweenPool.pop();
    if (pooled) {
      pooled.id = id;
      pooled.target = target;
      pooled.duration = duration;
      pooled.elapsed = 0;
      pooled.update = update;
      pooled.onComplete = onComplete;
      this.tweens.push(pooled);
    } else {
      this.tweens.push({
        id,
        target,
        duration,
        elapsed: 0,
        update,
        onComplete,
      });
    }
    return id;
  }

  private shakeOrigins = new WeakMap<Container, { x: number; y: number }>();

  /**
   * Smooth alpha fade-in transition for scenes or overlays (Emil Kowalski curve, <200ms).
   */
  public fadeIn(
    target: Container,
    durationSeconds = 0.12,
    onComplete?: () => void
  ): string {
    const dur = durationSeconds * this.getDurationScale();
    target.alpha = 0;
    return this.addTween(
      dur,
      (rawProgress) => {
        target.alpha = AnimationManager.easeOut(rawProgress);
      },
      () => {
        target.alpha = 1;
        onComplete?.();
      },
      target
    );
  }

  /**
   * Smooth alpha fade-out transition for scenes or overlays.
   */
  public fadeOut(
    target: Container,
    durationSeconds = 0.12,
    onComplete?: () => void
  ): string {
    const dur = durationSeconds * this.getDurationScale();
    const startAlpha = target.alpha;
    return this.addTween(
      dur,
      (rawProgress) => {
        target.alpha = Math.max(0, startAlpha * (1 - AnimationManager.easeOut(rawProgress)));
      },
      () => {
        target.alpha = 0;
        onComplete?.();
      },
      target
    );
  }

  /**
   * Smooth 180ms dispatch slide animating a shooter block flying into a tray slot.
   */
  public startDispatchSlide(
    parent: Container,
    color: ColorId,
    _ammo: number,
    width: number,
    height: number,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    onComplete: () => void
  ): void {
    const flightContainer = new Container();

    // Shared GraphicsContext for shooter block
    const ctx = GraphicAssets.getShooterContext(color, width, height, false);
    const gfx = new Graphics(ctx);
    flightContainer.addChild(gfx);

    flightContainer.position.set(fromX, fromY);
    parent.addChild(flightContainer);

    const dur = 0.18 * this.getDurationScale();
    this.addTween(
      dur,
      (rawProgress) => {
        const p = AnimationManager.easeOut(rawProgress);
        flightContainer.x = fromX + (toX - fromX) * p;
        flightContainer.y = fromY + (toY - fromY) * p;
        if (!this.fastMode) {
          const scaleDip = 1.0 + Math.sin(rawProgress * Math.PI) * 0.08;
          flightContainer.scale.set(scaleDip);
        }
      },
      () => {
        parent.removeChild(flightContainer);
        flightContainer.destroy({ children: true });
        onComplete();
      }
    );
  }

  /**
   * 110ms satisfying squash-and-pop animation on cube destruction.
   */
  public startCubePop(
    sprite: Container,
    tileSize: number,
    onComplete: () => void
  ): void {
    const origX = sprite.x;
    const origY = sprite.y;
    const cx = origX + tileSize / 2;
    const cy = origY + tileSize / 2;
    const dur = this.fastMode ? 0.06 : 0.11;

    this.addTween(
      dur,
      (rawProgress) => {
        const p = AnimationManager.easeOut(rawProgress);
        if (this.fastMode) {
          sprite.alpha = Math.max(0, 1 - p);
          return;
        }
        // Brief impact stretch then crisp dissolve
        const scale = rawProgress < 0.35
          ? 1.0 + (rawProgress / 0.35) * 0.22
          : 1.22 - ((rawProgress - 0.35) / 0.65) * 0.34;
        sprite.scale.set(scale);
        sprite.x = cx - (tileSize * scale) / 2;
        sprite.y = cy - (tileSize * scale) / 2;
        sprite.alpha = Math.max(0, 1 - Math.pow(p, 1.8));
      },
      () => {
        sprite.scale.set(1);
        sprite.alpha = 1;
        onComplete();
      },
      sprite
    );
  }

  /**
   * 160ms bounce and pop ejection when shooter ammo reaches zero.
   * Renders a dedicated flight container so SlotTrayView sprite destruction cannot crash tween.
   */
  public startShooterDepletionBounce(
    parent: Container,
    color: ColorId,
    width: number,
    height: number,
    startX: number,
    startY: number,
    onComplete?: () => void
  ): void {
    const bounceContainer = new Container();
    const ctx = GraphicAssets.getShooterContext(color, width, height, false);
    const gfx = new Graphics(ctx);
    bounceContainer.addChild(gfx);
    bounceContainer.position.set(startX, startY);
    parent.addChild(bounceContainer);

    const dur = 0.16 * this.getDurationScale();
    this.addTween(
      dur,
      (rawProgress) => {
        const p = AnimationManager.easeOut(rawProgress);
        if (!this.fastMode) {
          bounceContainer.y = startY - Math.sin(p * Math.PI) * 16;
          const scale = 1.0 + Math.sin(p * Math.PI) * 0.16;
          bounceContainer.scale.set(scale);
        }
        bounceContainer.alpha = Math.max(0, 1 - p);
      },
      () => {
        parent.removeChild(bounceContainer);
        bounceContainer.destroy({ children: true });
        onComplete?.();
      }
    );
  }

  /**
   * 140ms horizontal shake when player taps queue with all 5 launcher slots full.
   * Skipped in fastMode / reduced-motion.
   */
  public startTrayShake(target: Container): void {
    if (this.fastMode) return;

    let origin = this.shakeOrigins.get(target);
    if (!origin) {
      origin = { x: target.x, y: target.y };
      this.shakeOrigins.set(target, origin);
    }
    const origX = origin.x;

    this.addTween(
      0.14,
      (rawProgress) => {
        const decay = 1 - rawProgress;
        const offset = Math.sin(rawProgress * Math.PI * 6) * 7 * decay;
        target.x = origX + offset;
      },
      () => {
        target.x = origX;
      },
      target
    );
  }

  /**
   * Subtle 80–110ms micro-shake for high-impact chain explosions.
   * Skipped in fastMode / reduced-motion.
   */
  public startMicroShake(target: Container, intensity = 3.0, durationSeconds = 0.095): void {
    if (this.fastMode) return;

    let origin = this.shakeOrigins.get(target);
    if (!origin) {
      origin = { x: target.x, y: target.y };
      this.shakeOrigins.set(target, origin);
    }
    const origX = origin.x;
    const origY = origin.y;

    this.addTween(
      durationSeconds,
      (rawProgress) => {
        const decay = 1 - AnimationManager.easeOut(rawProgress);
        target.x = origX + Math.sin(rawProgress * Math.PI * 4) * intensity * decay;
        target.y = origY + Math.cos(rawProgress * Math.PI * 3) * intensity * 0.7 * decay;
      },
      () => {
        target.x = origX;
        target.y = origY;
      },
      target
    );
  }

  /**
   * Snappy <=100ms center-anchored button press/release feedback (75ms press, 95ms release).
   * Interruptible via target key; snaps in fastMode.
   */
  public animateButtonPress(
    target: Container,
    pressed: boolean,
    pressedScale = 0.96,
    pressedAlpha = 0.9
  ): void {
    const endScale = pressed ? pressedScale : 1.0;
    const endAlpha = pressed ? pressedAlpha : 1.0;
    if (this.fastMode) {
      this.cancelTweensForTarget(target);
      target.scale.set(endScale);
      target.alpha = endAlpha;
      return;
    }

    const startScale = target.scale.x;
    const startAlpha = target.alpha;
    const dur = pressed ? 0.075 : 0.095;

    this.addTween(
      dur,
      (rawP) => {
        const p = AnimationManager.easeOut(rawP);
        target.scale.set(startScale + (endScale - startScale) * p);
        target.alpha = startAlpha + (endAlpha - startAlpha) * p;
      },
      () => {
        target.scale.set(endScale);
        target.alpha = endAlpha;
      },
      target
    );
  }

  /**
   * Advances all active tweens by delta seconds with zero per-frame array allocations.
   */
  /**
   * 3-disc color merge animation:
   * 1. Source discs smoothly converge toward the target position using easeOut.
   * 2. Replacement disc enters with a crisp settle (0.85 -> 1.0) on completion.
   * Respects fastMode / reduced-motion via getDurationScale().
   */
  public startCubeMerge(
    sourceTargets: Array<{ container: Container; startX: number; startY: number }>,
    targetX: number,
    targetY: number,
    onConvergeComplete?: () => void
  ): void {
    const scale = this.getDurationScale();
    if (scale === 0) {
      onConvergeComplete?.();
      return;
    }

    const duration = 0.18 * scale;
    let completedCount = 0;

    for (const src of sourceTargets) {
      this.addTween(
        duration,
        (progress) => {
          const eased = AnimationManager.easeOut(progress);
          src.container.x = src.startX + (targetX - src.startX) * eased;
          src.container.y = src.startY + (targetY - src.startY) * eased;
          const s = 1 - 0.15 * eased;
          src.container.scale.set(s, s);
          src.container.alpha = 1 - 0.35 * eased;
        },
        () => {
          completedCount++;
          if (completedCount === sourceTargets.length) {
            onConvergeComplete?.();
          }
        },
        src.container
      );
    }
  }

  public startMagnetPulse(target: Container): void {
    const scale = this.getDurationScale();
    if (scale === 0) return;

    const duration = 0.24 * scale;
    this.addTween(
      duration,
      (progress) => {
        const eased = AnimationManager.easeOut(progress);
        const pulse = 1 + Math.sin(eased * Math.PI) * 0.025;
        target.scale.set(pulse, pulse);
      },
      () => {
        target.scale.set(1, 1);
      },
      target
    );
  }

  public startMagnetExpire(target: Container): void {
    const scale = this.getDurationScale();
    if (scale === 0) return;

    const duration = 0.16 * scale;
    this.addTween(
      duration,
      (progress) => {
        const eased = AnimationManager.easeOut(progress);
        target.alpha = 0.9 + 0.1 * eased;
      },
      () => {
        target.alpha = 1;
      },
      target
    );
  }

  /**
   * Hammer strike: giant mallet anticipation lift, accelerating swing, board-wide impact shockwaves, and recovery.
   */
  public startHammerStrike(
    parent: Container,
    tx: number,
    ty: number,
    boardContainer?: Container,
    onImpact?: () => void,
    extraImpactPoints: ReadonlyArray<{ x: number; y: number }> = [],
    shockwaveColor: number = 0xfacc15
  ): void {
    const scale = this.getDurationScale();
    if (scale === 0) {
      onImpact?.();
      return;
    }

    const isBoardWide = extraImpactPoints.length > 0;
    const baseScale = isBoardWide ? 1.45 : 1.05;

    const mallet = new Container();
    const head = new Graphics();
    head.roundRect(-14, -22, 28, 16, 4);
    head.fill({ color: 0xf59e0b });
    head.stroke({ width: 2, color: 0x78350f });
    const handle = new Graphics();
    handle.roundRect(-3, -6, 6, 26, 3);
    handle.fill({ color: 0x92400e });
    mallet.addChild(handle, head);
    mallet.x = tx + 14;
    mallet.y = ty - 20;
    mallet.rotation = -0.55;
    mallet.scale.set(baseScale);
    parent.addChild(mallet);

    let impacted = false;
    const total = 0.34 * scale;

    this.addTween(
      total,
      (p) => {
        if (p < 0.25) {
          // Anticipation: lift & wind-up
          const ap = AnimationManager.easeOut(p / 0.25);
          mallet.rotation = -0.55 - 0.35 * ap;
          mallet.y = ty - 20 - 10 * ap;
          mallet.scale.set(baseScale + 0.22 * ap);
        } else if (p < 0.55) {
          // Action: fast swing down to target
          const sp = (p - 0.25) / 0.3;
          const eased = sp * sp; // accelerating strike
          mallet.rotation = -0.9 + 1.15 * eased;
          mallet.y = ty - 30 + 24 * eased;
          mallet.scale.set(baseScale + 0.22 - 0.35 * eased);
        } else {
          if (!impacted) {
            impacted = true;
            if (boardContainer) {
              this.startMicroShake(boardContainer, isBoardWide ? 6.5 : 4.5);
            }
            onImpact?.();

            // Primary shockwave ring + impact flash
            const ring = new Graphics();
            ring.circle(0, 0, isBoardWide ? 36 : 26);
            ring.stroke({ width: isBoardWide ? 3.5 : 3, color: shockwaveColor, alpha: 0.92 });
            ring.x = tx;
            ring.y = ty;
            ring.scale.set(0.45);
            parent.addChild(ring);

            const flash = new Graphics();
            flash.circle(0, 0, isBoardWide ? 24 : 18);
            flash.fill({ color: 0xfef08a, alpha: 0.85 });
            flash.x = tx;
            flash.y = ty;
            flash.scale.set(0.5);
            parent.addChild(flash);

            const secondaryRings: Graphics[] = [];
            for (const pt of extraImpactPoints) {
              const secRing = new Graphics();
              secRing.circle(0, 0, 18);
              secRing.stroke({ width: 2.5, color: shockwaveColor, alpha: 0.85 });
              secRing.x = pt.x;
              secRing.y = pt.y;
              secRing.scale.set(0.4);
              parent.addChild(secRing);
              secondaryRings.push(secRing);
            }

            this.addTween(
              0.24 * scale,
              (rp) => {
                const re = AnimationManager.easeOut(rp);
                ring.scale.set(0.45 + (isBoardWide ? 2.8 : 1.45) * re);
                ring.alpha = 0.92 * (1 - re);
                flash.scale.set(0.5 + 0.9 * re);
                flash.alpha = 0.85 * (1 - re);
                for (const secRing of secondaryRings) {
                  secRing.scale.set(0.4 + 1.3 * re);
                  secRing.alpha = 0.85 * (1 - re);
                }
              },
              () => {
                parent.removeChild(ring);
                ring.destroy();
                parent.removeChild(flash);
                flash.destroy();
                for (const secRing of secondaryRings) {
                  parent.removeChild(secRing);
                  secRing.destroy();
                }
              },
              ring
            );
          }

          // Recovery: slight rebound & fade out
          const rp = AnimationManager.easeOut((p - 0.55) / 0.45);
          mallet.rotation = 0.25 - 0.18 * rp;
          mallet.y = ty - 6 - 10 * rp;
          mallet.scale.set(baseScale - 0.13 + 0.08 * rp);
          mallet.alpha = 1 - rp;
        }
      },
      () => {
        parent.removeChild(mallet);
        mallet.destroy({ children: true });
      },
      mallet
    );
  }

  /**
   * Magnet field rings: pulsing magnet core + 3 layered contracting field rings + collection burst.
   */
  /**
   * Magnetic energy waves + curved particle trails from selected shooter (fromX, fromY)
   * to the front of its queue column (toX, toY), with arrival callback.
   */
  public startMagnetQueuePull(
    parent: Container,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    onArrival?: () => void
  ): void {
    const scale = this.getDurationScale();
    if (scale === 0) {
      onArrival?.();
      return;
    }

    // 1. Magnetic energy waves at source
    this.startMagnetFieldRings(parent, fromX, fromY);

    // 2. Curved magnetic particle trails
    const trailColors = [0x38bdf8, 0xc084fc, 0xfacc15, 0x60a5fa];
    let arrived = false;
    for (let i = 0; i < 6; i++) {
      const spark = new Graphics();
      spark.circle(0, 0, 4.5);
      spark.fill({ color: trailColors[i % trailColors.length] });
      spark.x = fromX;
      spark.y = fromY;
      parent.addChild(spark);

      const curveOffset = (i % 2 === 0 ? 1 : -1) * (24 + (i % 3) * 12);
      const midX = (fromX + toX) * 0.5 + curveOffset;
      const midY = (fromY + toY) * 0.5;
      const delay = i * 0.025 * scale;
      const duration = 0.26 * scale + delay;

      this.addTween(
        duration,
        (p) => {
          const elapsed = p * duration;
          if (elapsed < delay) return;
          const t = Math.min(1, (elapsed - delay) / (duration - delay));
          const ease = 1 - Math.pow(1 - t, 3);
          const inv = 1 - ease;
          // Quadratic Bezier curve
          spark.x = inv * inv * fromX + 2 * inv * ease * midX + ease * ease * toX;
          spark.y = inv * inv * fromY + 2 * inv * ease * midY + ease * ease * toY;
          spark.alpha = t < 0.8 ? 1 : (1 - t) / 0.2;
          spark.scale.set(1 - t * 0.4);
          if (t >= 0.95 && !arrived) {
            arrived = true;
            onArrival?.();
          }
        },
        () => {
          spark.destroy();
        }
      );
    }
  }

  public startMagnetFieldRings(parent: Container, mx: number, my: number, onBurst?: () => void): void {
    const scale = this.getDurationScale();
    if (scale === 0) {
      onBurst?.();
      return;
    }

    const colors = [0xef4444, 0x93c5fd, 0xc084fc];
    let burstFired = false;

    for (let i = 0; i < 3; i++) {
      const ring = new Graphics();
      ring.circle(0, 0, 44);
      ring.stroke({ width: 2.5, color: colors[i], alpha: 0.85 });
      ring.x = mx;
      ring.y = my;
      ring.scale.set(2.2);
      ring.alpha = 0;
      parent.addChild(ring);

      const delay = i * 0.07 * scale;
      const total = 0.34 * scale + delay;
      this.addTween(
        total,
        (p) => {
          const elapsed = p * total;
          if (elapsed < delay) return;
          const localP = (elapsed - delay) / (0.34 * scale);
          const eased = AnimationManager.easeOut(localP);
          ring.scale.set(2.2 - 1.65 * eased);
          ring.alpha = Math.sin(localP * Math.PI) * 0.85;
          if (i === 1 && localP >= 0.75 && !burstFired) {
            burstFired = true;
            onBurst?.();
          }
        },
        () => {
          parent.removeChild(ring);
          ring.destroy();
        },
        ring
      );
    }
  }

  /**
   * Magic Wand cast: wand gesture + rotating magical rings + energy trails + sparkle burst.
   */
  public startWandCast(parent: Container, cx: number, cy: number, onBurst?: () => void): void {
    const scale = this.getDurationScale();
    if (scale === 0) {
      onBurst?.();
      return;
    }

    const burst = new Graphics();
    const spikes = 8;
    for (let i = 0; i < spikes; i++) {
      const angle = (i / spikes) * Math.PI * 2;
      const inner = 12;
      const outer = i % 2 === 0 ? 38 : 24;
      burst.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      burst.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    }
    burst.stroke({ width: 3, color: 0x38bdf8, alpha: 0.95 });
    burst.circle(0, 0, 18);
    burst.stroke({ width: 2, color: 0xfacc15, alpha: 0.85 });
    burst.x = cx;
    burst.y = cy;
    burst.scale.set(0.6);
    parent.addChild(burst);

    let sparkled = false;
    this.addTween(
      0.34 * scale,
      (p) => {
        const eased = AnimationManager.easeOut(p);
        burst.scale.set(0.6 + 1.15 * eased);
        burst.rotation = eased * Math.PI * 0.65;
        burst.alpha = 0.95 * (1 - eased);
        if (p >= 0.45 && !sparkled) {
          sparkled = true;
          onBurst?.();
        }
      },
      () => {
        parent.removeChild(burst);
        burst.destroy();
      },
      burst
    );
  }

  public update(deltaSeconds: number): void {
    let writeIdx = 0;
    const count = this.tweens.length;

    for (let i = 0; i < count; i++) {
      const tw = this.tweens[i];
      tw.elapsed += deltaSeconds;
      const progress = Math.min(1.0, tw.elapsed / tw.duration);
      tw.update(progress);

      if (progress >= 1.0) {
        const cb = tw.onComplete;
        tw.target = undefined;
        tw.onComplete = undefined;
        this.tweenPool.push(tw);
        cb?.();
      } else {
        this.tweens[writeIdx++] = tw;
      }
    }

    this.tweens.length = writeIdx;
  }

  public getActiveTweenCount(): number {
    return this.tweens.length;
  }

  public clear(): void {
    for (let i = 0; i < this.tweens.length; i++) {
      const tw = this.tweens[i];
      tw.target = undefined;
      tw.onComplete = undefined;
      this.tweenPool.push(tw);
    }
    this.tweens.length = 0;
  }
}
