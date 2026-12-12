# Hammer Booster — Original Behavior Evidence Record

- **Source**: Live gameplay recording `Record_2026-12-11-20-46-45.mp4` from `com.kiragan.blastjam` on Narzo 50 5G + IL2CPP metadata (`D:\This is Blast!.apk` / `phone_base.apk`)
- **Confidence Level**: **Verified** (observed directly in original app at `00:54`–`01:02`)

## Verified Original Behavior (`00:54`–`01:02`)

| Field | Verified Original Behavior |
|---|---|
| **Activation** | Tapping Hammer enters targeting mode, dims/highlights the board, and displays `"HAMMER — Tap on any color you want"` with a red `X` cancel button (`00:54`). |
| **Selection** | Player taps any board block of the desired color (e.g., yellow cube at `01:00`). |
| **Target Behavior** | **Clears all standard board blocks of the selected color** (all yellow cubes on the board are destroyed simultaneously at `01:01`–`01:02`). |
| **Affected Objects** | Every standard cube of the selected color across the entire board. Unrelated colors (blue, green) are untouched. |
| **Special-Object Interactions** | The `30`-HP yellow obstacle block on the right was **not** cleared by the yellow Hammer strike (`01:01`–`01:02`). |
| **Animation** | Giant Hammer appears, swings down with impact shockwave and color-matched cube fragments (`01:01`). |
| **Inventory Consumption** | Deducts 1 Hammer charge (`1` → `+`) on execution. |

## Implementation Notes
- **Core (`src/core/HammerBooster.ts`, `src/core/GameController.ts`, `src/core/types.ts`)**:
  - Replaced single-target 10-damage logic with `HammerBooster.isStandardCube` and `HammerBooster.collectMatchingStandardCubes`.
  - Explicitly excludes multi-HP obstacles (`hp > 1`, `maxHp > 1`, `isObstacle`, multi-cell `width`/`height`), chests (`isChest`), keys (`hasKey`), locked entities (`isLocked`), and non-`cube` `entityType`s.
  - Routes removals through `applyBoosterDamage` and `finalizeBoosterAction`, emitting `CUBE_DAMAGED`, `CUBE_DESTROYED`, `CUBE_REPLENISHED`, and `HAMMER_COLOR_CLEARED`.
- **Presentation (`src/presentation/GameScene.ts`, `src/presentation/BoardView.ts`, `src/presentation/AnimationManager.ts`)**:
  - Displays `"HAMMER — Tap on any color you want"` with a red `X` cancel button (`boosterCancelButton`) that disarms targeting without consuming inventory.
  - `BoardView` restricts Hammer targeting taps to `HammerBooster.isStandardCube` targets and dims ineligible entities.
  - `AnimationManager.startHammerStrike` plays a giant Hammer strike with board-wide shockwaves and color-matched cube explosions at all cleared cube positions.
