# Booster Balance Report

## 1. Booster Overview & Implemented Mechanics

| Booster | Unlock Level | Coin Cost | Max Uses / Level | Core Behavior |
|---|---:|---:|---:|---|
| **Magnet** | Level 3 | 100 | 2 | Queue selection: moves any non-front shooter (`rowIndex >= 1`) in any column (unlocked **or** locked) to row 0 without unlocking the column. |
| **Hammer** | Level 5 | 100 | 2 | Board-wide color clear: tapping a standard cube clears all eligible standard cubes of that color across the entire board simultaneously. |
| **Wand** | Level 7 | 100 | 2 | Front-line blast: deals `5` damage to every currently exposed cube along the bottom front line. |
| **Jack-in-the-Box (Slot 4)** | N/A | — | — | Non-interactive placeholder (`booster_jackbox_locked`) pending mechanic verification. |

## 2. Detailed Balance & Eligibility Analysis

### Hammer (`HammerBooster.ts` + `GameController.useHammerBooster`)
- **Eligibility Rules**: `HammerBooster.isStandardCube` requires `hp === 1`, `maxHp <= 1`, `!isObstacle`, `width === 1 && height === 1`, `!hasKey`, `!isChest`, `!isLocked`, and `entityType === undefined || entityType === 'cube'`.
- **Inventory & Cancellation**: Consumes `1` charge on valid execution (`storageService.consumeBooster('hammer')`). Red `X` cancel button (`boosterCancelButton`) or re-tapping the Hammer dock button disarms targeting with `0` inventory consumed.
- **Balance & Exploits**:
  - **High-value on dense 10×10 levels (L6–L20)**: Clearing an entire color across a 10×10 board removes ~10–20 visible cubes at once, triggering high combo chains (`x4.4`–`x5.0` observed in Chrome) and column replenishment.
  - **Protected against boss-skipping**: Excluding multi-HP `2×2` obstacles (`12–25` HP) and `hasKey` cubes prevents Hammer from bypassing boss HP or key objectives.
  - **Capped at `maxUsesPerLevel: 2`**: Prevents trivializing large levels via repeated color wipes.

### Magnet (`MagnetBooster.ts` + `QueueModel.bringToFront`)
- **Eligibility Rules**: Any shooter at `rowIndex >= 1` in any queue column (including `isLocked: true` columns). Preserves shooter `id`, `color`, `ammo`, relative order of other shooters, and keeps `col.isLocked` intact.
- **Inventory & Cancellation**: Consumes `1` charge on selection; red `X` cancel consumes `0`.
- **Balance & Exploits**:
  - **No lock-bypass exploit**: Moving a shooter to row 0 inside a locked column still blocks `dispatchShooter` until the required keys are collected; it only prepares the desired front shooter for when the lock opens (or lets players reorder deep unlocked columns on L6–L20 to avoid `SLOT_JAM`).
  - **Note on built-in Levels 11–20**: `buildColumns` in `levelData.ts` currently places only 1 shooter (`row 0`) in locked columns on Levels 11–20, so locked-column Magnet reordering is primarily impactful on multi-shooter locked columns like Level 21 (`Prism Bastion`, 4 shooters in locked col 1).

### Magic Wand (`GameController.useWandBooster`)
- **Eligibility Rules**: Targets `board.getExposedCubes()` (bottom-most active cube per column), dealing `5` damage each.
- **Before vs. After Balance**:
  - **Before**: Cost `120` coins (more than Hammer's `100` coins) and dealt `2` damage per exposed bottom-row cube (~6–10 HP on standard boards and only `2` HP off a `20`-HP obstacle).
  - **After**: Aligned `coinCost` to `100` coins (matching Magnet and Hammer) and increased front-line damage to `5` per exposed target (`GameController.ts`, `boosterConfig.ts`). On 10×10 levels (L7–L20), Wand now clears the entire front row of 1-HP cubes AND deals meaningful `5` HP damage to exposed `12–25`-HP `2×2` obstacles—giving Wand a distinct anti-obstacle niche compared to Hammer's board-wide standard-cube color clear.
