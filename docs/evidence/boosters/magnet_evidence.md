# Magnet Booster — Original Behavior Evidence Record

- **Source**: Live gameplay recording `Record_2026-12-11-20-46-45.mp4` from `com.kiragan.blastjam` on Narzo 50 5G + IL2CPP metadata
- **Confidence Level**: **Verified** (UI & rule text observed at `00:44`–`00:51` and `01:06`–`01:15`)

## Verified Original Behavior (`00:44`–`00:51`)

| Field | Verified Original Behavior |
|---|---|
| **Activation** | Tapping Magnet when `0` charges opens the `"MAGNET BOOSTER"` modal; when charges > 0, enters shooter selection mode. |
| **Selection** | `"PICK ANY SHOOTER, EVEN IF IT'S LOCKED"` — player selects any shooter from the queue, including shooters in locked columns/positions. |
| **Target Behavior** | Pulls the selected shooter forward to the front/available position while preserving other shooters. |
| **Animation** | `PlayMagnetAnimation` (metadata) + smooth forward pull shown in the Magnet preview (`00:50`–`00:51`). |

## Implementation Notes
- **Core (`src/core/QueueModel.ts`, `src/core/MagnetBooster.ts`, `src/core/GameController.ts`)**:
  - Removed the `col.isLocked` restriction from `QueueModel.isEligibleForMagnet`, `QueueModel.bringToFront`, and `MagnetBooster.getEligibleTargets`.
  - Preserves shooter ID, color, ammo, relative order of unaffected shooters, and keeps `col.isLocked` intact without permanently unlocking the column.
  - Leaves unrelated `useMagnetBooster` board-disc Magnet behavior untouched.
- **Presentation (`src/presentation/GameScene.ts`, `src/presentation/QueueView.ts`)**:
  - Displays `"MAGNET BOOSTER — PICK ANY SHOOTER, EVEN IF IT'S LOCKED"` with a red `X` cancel button (`boosterCancelButton`).
  - `QueueView` highlights and enables `magnetSelect` on non-front shooters in both unlocked and locked columns while keeping `startMagnetQueuePull` animation.
