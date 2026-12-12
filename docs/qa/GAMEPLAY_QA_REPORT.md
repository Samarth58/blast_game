# Gameplay, Visual & Mobile QA Report

## 1. Gameplay State Verification Matrix (14 Core Checks)

| # | Check | Status | Verification Evidence |
|---:|---|---|---|
| 1 | Level starts correctly | **PASS** | Verified in Chrome (`?level=1, 5, 11, 12, 20, 21, 22`) and `SceneGraphSmoke.test.ts`. |
| 2 | Shooter selection works | **PASS** | Verified in `Milestone3Gameplay.test.ts`, `Boosters.test.ts`, and Chrome (`?level=1, 11, 21`). |
| 3 | Shooting consumes correct ammo | **PASS** | Verified in `BulletOriginAndSnowball.test.ts` and `LevelSolvabilityAudit.test.ts` (all 22 levels). |
| 4 | Board discs move & replenish correctly | **PASS** | Verified in `BoardMovementAndReplenishment.test.ts` (**9/9**) and Chrome L11. |
| 5 | Obstacles receive correct damage | **PASS** | Verified in `Milestone5QAAudit.test.ts` and `LevelSolvabilityAudit.test.ts`. |
| 6 | Keys & chests behave correctly | **PASS** | Keys unlock locked columns (`GameController.ts`, `Boosters.test.ts`); `isChest` is excluded from Hammer (`Boosters.test.ts`). No built-in level currently authors `isChest`. |
| 7 | Shooter-tray merging works | **PASS** | Verified in `ColorMerge.test.ts` (**9/9**: 3 same-color shooters combine ammo & free 2 slots). |
| 8 | Board-disc auto-merging disabled | **PASS** | Verified in `ColorMerge.test.ts` (**9/9**) and `MagnetPowerUp.test.ts` (**7/7**). |
| 9 | Win conditions work | **PASS** | Verified across all 22 levels in `LevelSolvabilityAudit.test.ts` (**22/22**). |
| 10 | Loss conditions work | **PASS** | `SLOT_JAM` and `AMMO_EXHAUSTED` verified in `BoardMovementAndReplenishment.test.ts` & `Milestone7Hardening.test.ts`. |
| 11 | Restart resets level correctly | **PASS** | `GameScene` / `main.ts` creates fresh `GameController` and `ScoreSystem` on restart. |
| 12 | Level completion unlocks next level | **PASS** | **Fixed P1**: `StorageService.ts` previously capped `highestUnlockedLevel` at `20`; updated to `22`. Verified in `ProgressionAndScoring.test.ts`. |
| 13 | Progress survives page reload | **PASS** | Verified in Chrome `localStorage` reload (`highestUnlockedLevel: 22`, `levelProgress['21']` preserved). |
| 14 | Hearts & inventory persist correctly | **PASS** | Fixed `lastHeartRegenAt` persistence in `StorageService.ts`; verified in `HeartRegeneration.test.ts` (**5/5**), `StorageServiceEconomy.test.ts` (**21/21**), and Chrome reload. |

## 2. Visual & Mobile QA (Multi-Viewport)

| Viewport | Canvas Rect | Overflow X / Y | Alignment & Readability | Console Errors |
|---|---|---|---|---|
| `540 × 960` (Logical) | `540×960` at `(0, 0)` | `false / false` | Crisp board, tray, queue, and booster dock | `0` |
| `390 × 844` (iPhone) | `390×693` at `(0, 76)` | `false / false` | Properly letterboxed contain-fit, legible badges | `0` |
| `360 × 800` (Compact Mobile) | `360×640` at `(0, 80)` | `false / false` | Properly scaled, touch targets legible | `0` |
| `1280 × 720` (Desktop) | `405×720` at `(438, 0)` | `false / false` | Centered portrait stage, zero clipping | `0` |

## 3. Prioritized Findings & Fixes Applied

### P0 (Game-Breaking) — Fixed
- **Level 20 (`Twilight Finale Boss`) 6-Color Pigeonhole Deadlock**: 6 colors with `30`-ammo shooters caused unavoidable `SLOT_JAM` in the 5-slot tray. Fixed by aligning Level 20's palette to its 4 boss colors + `darkGray` (5 colors total).

### P1 (Gameplay / Progression Bugs) — Fixed
- **StorageService Level 21–22 Persistence Cap** ([StorageService.ts](file:///D:/blast_game/src/storage/StorageService.ts)): `loadProgression()` and `recordLevelCompletion()` capped `highestUnlockedLevel` and `levelProgress` at `20`, resetting Level 21–22 unlocks on reload. Updated cap to `22`.
- **Heart Regeneration Timestamp Persistence** ([StorageService.ts](file:///D:/blast_game/src/storage/StorageService.ts)): `loadProgression()` dropped `lastHeartRegenAt`. Restored persistence (`HeartRegeneration.test.ts` **5/5**).
- **BoardView Replenished Disc Alpha Regression** ([BoardView.ts](file:///D:/blast_game/src/presentation/BoardView.ts)): Fixed `alpha` overwrite when `hammerTargeting` is `false` (`BoardMovementAndReplenishment.test.ts` **9/9**).

### P2 (Difficulty & Balance) — Reviewed & Updated
- **Magic Wand vs. Hammer Balance (Fixed)**: Aligned `wand.coinCost` from `120` → `100` and increased `useWandBooster()` front-line damage from `2` → `5` (`GameController.ts`, `boosterConfig.ts`) to give Wand a clear anti-obstacle front-line role.
- **Mystery Shooters Milestone (Fixed)**: Updated `FEATURE_UNLOCK_MILESTONES` in `src/config/boosterConfig.ts` from `unlockLevel: 6` → `21` to match actual Mystery Shooter introduction in Levels 21–22.
- **Level 22 (`New Level`) (Reviewed & Retained)**: Studio-exported bonus level (`200/200` HP/ammo, `2` unused keys, `stage: 1`, `enableColorMerge: false`); verified solvable (`won=true, stars=3, ticks=308`) and retained intact.
- **Level 21 (`Prism Bastion`)**: `72` HP is shorter than Levels 10–20 (`500–712` HP) by design as a compact multi-lock/mystery showcase.

### P3 (Visual Polish) — Fixed
- **Deep Queue Overlap Behind Booster Dock (`QueueView.ts`)**:
  - **Before**: On levels with 5+ shooters per column (e.g., L11, L22), queue row 4+ rendered visibly behind `BoosterDockView` (`y: 876..944`).
  - **After**: Added a `queueMask` clipped to `PRESENTATION_LAYOUT.queueBounds` (`y: 622..866`) and hid/disabled pointer interaction on `r >= 4` until shooters advance into rows `0..3`. Verified across `540×960`, `390×844`, `360×800`, and `1280×720` in Chrome (`qa_vp_360x800_L11.png`, `qa_rep_L22.png`) with `0` hidden shooters and `0` console/page errors.

## 4. Final Automated Verification
- `npx vitest run`: **40 passed (40 test files)**; **264 passed (264 tests)**, **0 errors** (resolved Vitest worker `onTaskUpdate` RPC timeout by yielding `setImmediate` per beam depth in `LevelSolvabilityAudit.test.ts`).
- `npx tsc --noEmit`: **Passed (`0` errors)**.
- `npm run build`: **Passed** (`828` modules transformed, built in `12.15s`).
- **Chrome Smoke Tests (`?level=1, 5, 11, 12, 20, 21, 22` + `540×960`, `390×844`, `360×800`, `1280×720`)**: All rendered cleanly with `0` console errors and `0` page errors.
