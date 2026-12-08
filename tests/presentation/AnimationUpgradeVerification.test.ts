import { describe, it, expect } from 'vitest';
import { Container } from 'pixi.js';
import { GameController } from '../../src/core/GameController';
import { PLAYABLE_LEVELS, LevelConfig } from '../../src/levels/levelData';
import { GameScene } from '../../src/presentation/GameScene';
import { AnimationManager } from '../../src/presentation/AnimationManager';
import { ParticleSystem } from '../../src/presentation/ParticleSystem';
import { VictoryOverlay } from '../../src/presentation/VictoryOverlay';
import { DefeatOverlay } from '../../src/presentation/DefeatOverlay';
import { ScoreSystem } from '../../src/core/ScoreSystem';

function runHeadlessSimulation(
  level: LevelConfig,
  mode: 'pure' | 'anim_on' | 'fast_mode',
  maxTicks = 1200,
  forceLoss = false
) {
  const controller = new GameController(level);
  const scoreSystem = new ScoreSystem();
  const scene =
    mode === 'pure'
      ? null
      : new GameScene({ controller, scoreSystem });

  if (scene && mode === 'fast_mode') {
    scene.setFastMode(true);
  }

  let tick = 0;
  while (controller.getStatus() === 'PLAYING' && tick < maxTicks) {
    tick++;

    // Smart greedy or slot-jamming strategy
    if (tick % 12 === 1) {
      const cols = controller.getQueue().getAllColumns();
      if (forceLoss) {
        // Dispatch from whatever unlocked column is available to jam slots or exhaust
        for (let c = 0; c < cols.length; c++) {
          if (!cols[c].isLocked && cols[c].shooters.length > 0) {
            const res = controller.dispatchShooter(c);
            if (res.success) {
              if (scene) {
                scene.handleGameEvents(res.events);
                scene.syncFromController(controller);
              }
              break;
            }
          }
        }
      } else {
        // Prefer columns whose head shooter matches exposed cubes
        const exposedColors = new Set(
          controller.getBoard().getExposedCubes().map((cube) => cube.color)
        );
        const activeSlotColors = new Set(
          controller
            .getSlotTray()
            .getOccupiedSlots()
            .map((s) => s.shooter?.color)
            .filter(Boolean)
        );
        let chosen = -1;
        for (let c = 0; c < cols.length; c++) {
          const head = cols[c].shooters[0];
          if (
            !cols[c].isLocked &&
            head &&
            exposedColors.has(head.color) &&
            !activeSlotColors.has(head.color)
          ) {
            chosen = c;
            break;
          }
        }
        if (chosen === -1 && controller.getSlotTray().isEmpty()) {
          for (let c = 0; c < cols.length; c++) {
            if (!cols[c].isLocked && cols[c].shooters.length > 0) {
              chosen = c;
              break;
            }
          }
        }
        if (chosen !== -1 && controller.getSlotTray().getFirstVacantSlot() !== -1) {
          const res = controller.dispatchShooter(chosen);
          if (res.success && scene) {
            scene.handleGameEvents(res.events);
            scene.syncFromController(controller);
          }
        }
      }
    }

    const events = controller.tick();
    if (scene) {
      if (events.length > 0) {
        scene.handleGameEvents(events);
      }
      scene.updateAnimations(1 / 60);
      scene.syncFromController(controller);
    } else {
      scoreSystem.updateTick(controller.getTotalTicks());
      for (const evt of events) {
        if (evt.type === 'CUBE_DESTROYED') {
          scoreSystem.onCubeDestroyed(evt.tick, false);
        } else if (evt.type === 'CUBE_DAMAGED') {
          scoreSystem.onCubeDamaged(evt.damage, evt.tick);
        } else if (evt.type === 'LEVEL_WON') {
          let remainingAmmo = 0;
          for (const col of controller.getQueue().getAllColumns()) {
            for (const s of col.shooters) remainingAmmo += s.ammo;
          }
          for (const slot of controller.getSlotTray().getOccupiedSlots()) {
            remainingAmmo += slot.shooter?.ammo ?? 0;
          }
          scoreSystem.calculateCompletionBonus(evt.totalTicks, remainingAmmo);
        }
      }
    }
  }

  return {
    status: controller.getStatus(),
    lossReason: controller.getLossReason(),
    totalTicks: controller.getTotalTicks(),
    score: scoreSystem.getScore(),
    cubes: controller.getBoard().getAllCubes().map((c) => ({ id: c.id, hp: c.hp, row: c.row, col: c.col })),
    remainingTargets: controller.getRemainingTargetUnits(),
  };
}

describe('Animation Upgrade Verification (Determinism, Pooling, Interruptibility, Performance)', () => {
  it('guarantees 100% identical game outcomes (win, loss, chain level) with animations ON, fastMode, and OFF', () => {
    // 1. Level 1 WIN determinism
    const winPure = runHeadlessSimulation(PLAYABLE_LEVELS[0], 'pure');
    const winAnim = runHeadlessSimulation(PLAYABLE_LEVELS[0], 'anim_on');
    const winFast = runHeadlessSimulation(PLAYABLE_LEVELS[0], 'fast_mode');
    expect(winPure.status).toBe('WON');
    expect(winAnim).toEqual(winPure);
    expect(winFast).toEqual(winPure);

    // 2. Level 7 (Prism Cascade - long chain reaction) WIN determinism
    const chainPure = runHeadlessSimulation(PLAYABLE_LEVELS[6], 'pure');
    const chainAnim = runHeadlessSimulation(PLAYABLE_LEVELS[6], 'anim_on');
    const chainFast = runHeadlessSimulation(PLAYABLE_LEVELS[6], 'fast_mode');
    expect(chainAnim).toEqual(chainPure);
    expect(chainFast).toEqual(chainPure);

    // 3. LOSS determinism (Level 4 forced slot jam)
    const lossLevel: LevelConfig = {
      ...PLAYABLE_LEVELS[3],
      board: {
        ...PLAYABLE_LEVELS[3].board,
        cubes: PLAYABLE_LEVELS[3].board.cubes.map((c) => ({ ...c, color: 'green' })),
      },
    };
    const lossPure = runHeadlessSimulation(lossLevel, 'pure', 8000, true);
    const lossAnim = runHeadlessSimulation(lossLevel, 'anim_on', 8000, true);
    const lossFast = runHeadlessSimulation(lossLevel, 'fast_mode', 8000, true);
    expect(lossPure.status).toBe('LOST');
    expect(lossAnim).toEqual(lossPure);
    expect(lossFast).toEqual(lossPure);
  });

  it('enforces hard particle cap (POOL_SIZE = 160) during extreme chain reactions', () => {
    const ps = new ParticleSystem();
    for (let i = 0; i < 25; i++) {
      ps.spawnCubeExplosion(100 + i * 5, 200, 'blue', 14, 6);
    }
    expect(ps.getActiveCount()).toBeLessThanOrEqual(ParticleSystem.POOL_SIZE);
    expect(ps.children.length).toBe(ParticleSystem.POOL_SIZE);

    // fastMode spawns fewer particles
    ps.clear();
    ps.setFastMode(true);
    ps.spawnCubeExplosion(100, 200, 'yellow', 12, 5);
    expect(ps.getActiveCount()).toBe(4);
  });

  it('handles rapid input spam and mid-animation interruption without tween stacking or position drift', () => {
    const mgr = new AnimationManager();
    const tray = new Container();
    tray.x = 42;

    // Spam tray shake 10 times mid-flight
    for (let i = 0; i < 10; i++) {
      mgr.startTrayShake(tray);
      mgr.update(0.02);
    }
    expect(mgr.getActiveTweenCount()).toBe(1);

    // Finish shake -> must return to exact original x = 42
    mgr.update(0.2);
    expect(mgr.getActiveTweenCount()).toBe(0);
    expect(tray.x).toBe(42);

    // Spam button press/release
    const btn = new Container();
    for (let i = 0; i < 8; i++) {
      mgr.animateButtonPress(btn, i % 2 === 0);
      mgr.update(0.03);
    }
    expect(mgr.getActiveTweenCount()).toBe(1);
    mgr.animateButtonPress(btn, false);
    mgr.update(0.15);
    expect(btn.scale.x).toBeCloseTo(1, 4);
    expect(btn.alpha).toBeCloseTo(1, 4);

    // Rapid queue dispatch in GameScene never blocks input
    const controller = new GameController(PLAYABLE_LEVELS[0]);
    const scene = new GameScene({ controller });
    const cols = controller.getQueue().getAllColumns();
    const head0 = scene.queueView.getShooterSprite(cols[0].shooters[0].id);
    const head1 = scene.queueView.getShooterSprite(cols[1].shooters[0].id);
    head0?.emit('pointerdown' as any);
    head1?.emit('pointerdown' as any);
    expect(controller.getSlotTray().getOccupiedSlots().length).toBe(2);
  });

  it('avoids scale(0) entrances and supports skippable Victory and Defeat sequences', () => {
    const victory = new VictoryOverlay({
      levelId: 1,
      score: 12000,
      bestScore: 10000,
      stars: 3,
      isNewHigh: true,
      coinsAwarded: 50,
      coinBalance: 150,
      hasNextLevel: true,
      onNextLevel: () => {},
      onReplay: () => {},
      onGoToLevels: () => {},
    });

    // Stars must not start at scale(0)
    const modalCard = victory.children[1] as Container;
    expect(modalCard.scale.x).toBeGreaterThanOrEqual(0.9);

    // Skip intro immediately completes entrance
    victory.skipIntro();
    expect(modalCard.alpha).toBe(1);
    expect(modalCard.scale.x).toBe(1);

    const defeat = new DefeatOverlay({
      levelId: 1,
      reason: 'SLOT_JAM',
      score: 1500,
      remainingHearts: 4,
      onRetry: () => {},
      onGoToLevels: () => {},
    });
    defeat.skipIntro();
    const defeatCard = defeat.children[1] as Container;
    expect(defeatCard.alpha).toBe(1);
    expect(defeatCard.scale.x).toBe(1);
  });

  it('stays well within the 16.7ms (60fps) frame budget under worst-case chain load', () => {
    const controller = new GameController(PLAYABLE_LEVELS[6]);
    const scene = new GameScene({ controller });

    // Saturate particle pool (160 live particles) + trigger board & slot animations
    for (let i = 0; i < 16; i++) {
      scene.particleSystem.spawnCubeExplosion(100 + i * 20, 200, 'blue', 12, 5);
    }
    for (let s = 0; s < 5; s++) {
      scene.slotTrayView.aimAndRecoil(s, 0.3);
    }

    const iterations = 120;
    const start = performance.now();
    for (let i = 0; i < iterations; i++) {
      scene.updateAnimations(1 / 60);
    }
    const elapsedMs = performance.now() - start;
    const avgFrameMs = elapsedMs / iterations;

    console.log(`[PERF] Worst-case animation update avg: ${avgFrameMs.toFixed(4)} ms/frame`);
    // CPU animation update should be a tiny fraction of 16.7ms
    expect(avgFrameMs).toBeLessThan(4.0);
  });
});
