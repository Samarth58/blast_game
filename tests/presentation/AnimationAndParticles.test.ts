import { describe, it, expect } from 'vitest';
import { Container } from 'pixi.js';
import { AnimationManager } from '../../src/presentation/AnimationManager';
import { ParticleSystem } from '../../src/presentation/ParticleSystem';
import { GameScene } from '../../src/presentation/GameScene';
import { GameController } from '../../src/core/GameController';
import { SCRIPTED_LEVEL } from '../fixtures/scriptedLevel';
import { GameEvent } from '../../src/core/types';

describe('AnimationManager (Tactile Tweens & Easing)', () => {
  it('implements pure cubic and back easing functions correctly', () => {
    expect(AnimationManager.easeOutCubic(0)).toBe(0);
    expect(AnimationManager.easeOutCubic(1)).toBe(1);
    expect(AnimationManager.easeOutCubic(0.5)).toBeCloseTo(0.875, 4);

    expect(AnimationManager.easeOutBack(0)).toBeCloseTo(0, 4);
    expect(AnimationManager.easeOutBack(1)).toBeCloseTo(1, 4);
    // Overshoots slightly past 1.0 before settling
    expect(AnimationManager.easeOutBack(0.8)).toBeGreaterThan(1.0);
  });

  it('advances tweens over time and fires onComplete callback', () => {
    const mgr = new AnimationManager();
    let completed = false;
    let lastProgress = 0;

    mgr.addTween(
      0.1, // 100ms
      (p) => {
        lastProgress = p;
      },
      () => {
        completed = true;
      }
    );

    expect(mgr.getActiveTweenCount()).toBe(1);

    // Step 50ms (halfway)
    mgr.update(0.05);
    expect(lastProgress).toBeCloseTo(0.5, 2);
    expect(completed).toBe(false);

    // Step another 60ms (completes)
    mgr.update(0.06);
    expect(lastProgress).toBe(1.0);
    expect(completed).toBe(true);
    expect(mgr.getActiveTweenCount()).toBe(0);
  });

  it('performs tray shake oscillation and returns target to original position', () => {
    const mgr = new AnimationManager();
    const target = new Container();
    target.x = 20;

    mgr.startTrayShake(target);
    expect(mgr.getActiveTweenCount()).toBe(1);

    // Mid-shake: target.x oscillates away from 20
    mgr.update(0.04);
    expect(target.x).not.toBe(20);

    // Advance to end of shake (140ms)
    mgr.update(0.12);
    expect(mgr.getActiveTweenCount()).toBe(0);
    expect(target.x).toBe(20);
  });

  it('runs shooter depletion bounce and cleans up flight container', () => {
    const mgr = new AnimationManager();
    const parent = new Container();
    let completed = false;

    mgr.startShooterDepletionBounce(parent, 'blue', 60, 60, 50, 400, () => {
      completed = true;
    });

    expect(mgr.getActiveTweenCount()).toBe(1);
    expect(parent.children.length).toBe(1);

    // Advance 80ms (halfway)
    mgr.update(0.08);
    expect(completed).toBe(false);

    // Advance past 160ms completion
    mgr.update(0.1);
    expect(completed).toBe(true);
    expect(mgr.getActiveTweenCount()).toBe(0);
    expect(parent.children.length).toBe(0);
  });
});

describe('ParticleSystem (Object Pooling & Physics)', () => {
  it('pre-allocates a fixed pool of 160 particles with zero runtime allocations', () => {
    const ps = new ParticleSystem();
    expect(ps.children.length).toBe(ParticleSystem.POOL_SIZE);
    expect(ps.getActiveCount()).toBe(0);
  });

  it('spawns color-matched cube explosions and recycles particles on death', () => {
    const ps = new ParticleSystem();

    ps.spawnCubeExplosion(100, 200, 'blue', 12);
    expect(ps.getActiveCount()).toBe(12);

    // Advance 100ms (particles active in air)
    ps.update(0.1);
    expect(ps.getActiveCount()).toBe(12);

    // Advance 500ms (all particles exceed maxLife ~0.4s and return to pool)
    ps.update(0.5);
    expect(ps.getActiveCount()).toBe(0);
  });

  it('spawns impact flash rings and sparks upon bullet hit', () => {
    const ps = new ParticleSystem();

    ps.spawnImpactFlash(150, 150, 'yellow');
    // 1 ring + 4 micro sparks = 5 particles
    expect(ps.getActiveCount()).toBe(5);

    // Advance 200ms -> all expire
    ps.update(0.2);
    expect(ps.getActiveCount()).toBe(0);
  });
});

describe('GameScene Visual Integration', () => {
  it('owns AnimationManager and ParticleSystem, and reacts to simulation events', () => {
    const controller = new GameController(SCRIPTED_LEVEL);
    const scene = new GameScene({ controller });

    expect(scene.animationManager).toBeInstanceOf(AnimationManager);
    expect(scene.particleSystem).toBeInstanceOf(ParticleSystem);

    // Simulate CUBE_DESTROYED event
    const events: GameEvent[] = [
      {
        type: 'CUBE_DESTROYED',
        tick: 1,
        cubeId: 'c_0_0',
        col: 0,
        row: 0,
        color: 'blue',
        droppedKey: false,
      },
    ];

    scene.handleGameEvents(events);
    expect(scene.particleSystem.getActiveCount()).toBe(12);

    // Simulate CUBE_DAMAGED event
    const hitEvents: GameEvent[] = [
      {
        type: 'CUBE_DAMAGED',
        tick: 2,
        cubeId: 'c_1_0',
        col: 1,
        row: 0,
        damage: 1,
        remainingHp: 1,
        color: 'yellow',
      },
    ];
    scene.handleGameEvents(hitEvents);
    expect(scene.particleSystem.getActiveCount()).toBe(12 + 5);

    // Advancing animations updates particles and tweens
    scene.updateAnimations(0.6);
    expect(scene.particleSystem.getActiveCount()).toBe(0);
  });
});
