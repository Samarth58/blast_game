# Original Booster Analysis — `D:\This is Blast!.apk`

## 1. Scope & Methodology
- **Target**: `com.kiragan.blastjam` (pulled from connected Narzo 50 5G: `base.apk` + `split_config.arm64_v8a.apk`) and `D:\This is Blast!.apk`.
- **Binary & Metadata Extracted**:
  - `libil2cpp.so` (ARM64-v8a ELF, 77,847,080 bytes)
  - `global-metadata.dat` (IL2CPP v31, unencrypted, 22,482,748 bytes)
- **Limitation**: REA `inspect_il2cpp_metadata` with `binary_path` reports `code-gen-modules-not-found: A loader-owned module name pointer could match an additional module record` on this IL2CPP v31 binary, preventing automatic metadata-to-native-address resolution. Per project rules, no mechanics are inferred from class/method names alone.

## 2. Magnet Summary
- **Recovered Symbols**: `Magnet`, `MagnetAdd`, `ExtraMagnet`, `OnExtraPowerUpMagnetAdded`, `PlayMagnetAnimation`.
- **Static Conclusion**: Magnet has a dedicated animation (`PlayMagnetAnimation`) and inventory/extra-powerup hooks, but its exact targeting/movement logic cannot be verified without decompiling `libil2cpp.so` or observing live gameplay.

## 3. Hammer Summary
- **Recovered Symbols**: `PowerUpHammerController`, `PowerUpHammer`, `PowerUpHammerCamera`, `EnterHammerRoutine`, `IsHammerTarget`, `HammerTap`, `ExecuteHammer`, `HammerHit`, `PlayHammerUIParticles`, `BoosterHammerConfigAsset` (`HammerBlinkInDuration`, `HammerBlinkInterval`, `HammerBlinkOutDuration`, `HammerDropSpeedFactor`, `HammerHitDelay`, `HammerMaximumZPosition`).
- **Static Conclusion**: Hammer enters a dedicated routine (`EnterHammerRoutine`), validates targets (`IsHammerTarget`), handles tap (`HammerTap`), executes (`ExecuteHammer` / `HammerHit`), and plays blink + drop + particle animations. Whether `ExecuteHammer` clears all blocks of one selected color or damages a single target **cannot be confirmed** from `global-metadata.dat` alone.

## 4. Implementation Status (Updated)
1. **Hammer**: Implemented board-wide standard-cube color clearing in `HammerBooster.ts`, `GameController.ts`, `BoardView.ts`, `AnimationManager.ts`, and `GameScene.ts` matching `hammer_evidence.md` (with `"HAMMER — Tap on any color you want"`, red `X` cancel, and exclusion of multi-HP obstacles, chests, keys, and locked entities).
2. **Magnet**: Updated `QueueModel.ts`, `MagnetBooster.ts`, `QueueView.ts`, and `GameScene.ts` to allow selecting locked-column shooters (`"MAGNET BOOSTER — PICK ANY SHOOTER, EVEN IF IT'S LOCKED"`) without permanently unlocking the column or altering board-disc Magnet behavior.
3. **Tests**: Added unit and `GameScene` integration tests in `tests/core/Boosters.test.ts` covering both mechanics, scoring, replenishment, inventory consumption, and cancellation.
