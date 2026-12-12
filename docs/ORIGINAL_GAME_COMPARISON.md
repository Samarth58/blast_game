# Original Game Comparison Audit — *This is Blast!*

**Project:** `D:\blast_game`  
**Audit Date:** 2026-12-07  
**Evidence Inspected:** `docs/evidence/*.png` (5 reference captures)  
**Source Inspected:** `src/presentation/*`, `src/core/*`, `src/main.ts`

---

## 1. Complete Screen Inventory

### Existing Screens & Overlays in Our Implementation
| Screen / Overlay | File | Status |
|---|---|---|
| Loading Screen | [LoadingScene.ts](file:///d:/blast_game/src/presentation/LoadingScene.ts) | Implemented |
| Home Screen | [HomeScene.ts](file:///d:/blast_game/src/presentation/HomeScene.ts) | Implemented |
| Level Selection | [LevelSelectScene.ts](file:///d:/blast_game/src/presentation/LevelSelectScene.ts) | Implemented |
| Gameplay Screen | [GameScene.ts](file:///d:/blast_game/src/presentation/GameScene.ts) | Implemented |
| Victory Overlay | [VictoryOverlay.ts](file:///d:/blast_game/src/presentation/VictoryOverlay.ts) | Implemented |
| Defeat Overlay | [DefeatOverlay.ts](file:///d:/blast_game/src/presentation/DefeatOverlay.ts) | Implemented |
| Pause Overlay | [PauseOverlay.ts](file:///d:/blast_game/src/presentation/PauseOverlay.ts) | Implemented |

### Screens That Do Not Exist in Our Implementation
| Screen / Feature | Evidence / Reference | Notes |
|---|---|---|
| **Shop Screen** | Bottom nav tab `'shop'` in `StitchNavChrome.ts` | Tab exists in bottom nav, but no Shop scene/modal is implemented. |
| **Leaderboard Screen** | Bottom nav tab `'leaderboard'` in `StitchNavChrome.ts` | Tab exists in bottom nav, but no Leaderboard scene/modal is implemented. |
| **Team / Social Screen** | Bottom nav tab `'team'` in `StitchNavChrome.ts` | Tab exists in bottom nav, but no Team scene/modal is implemented. |

---

## 2. Original vs. Current Implementation Comparison (Gameplay Screen)

| Area | Original (*This is Blast!* Evidence) | Current Implementation |
|---|---|---|
| **Top HUD** | Left: red heart with count (`1`); Center: cream pill (`Level 14`); Right: 3-cube stack icon + white pill with remaining count (`543`). | `GameScene.ts` renders top HUD with hearts, level pill, objective/score, and remaining cube counter. |
| **Board (Zone 1)** | 10×10 grid in rounded periwinkle frame; glossy 3D-beveled cubes; 2×2 armored blocks (`20`); tall 2-cell golden keys (`frame_01_39_8_2col_queue_padlock.png`). | `BoardView.ts` renders dynamic grid, 2×2 multi-cell blocks, HP badges, and key icons. |
| **Slot Tray (Zone 2)** | 5 rounded purple-slate recessed slots; shooters tilt/recoil while firing and pop/spin out at `ammo === 0` (`frame_00_39_9_slot_pop_at_ammo_0.png`). | `SlotTrayView.ts` renders 5 slots and shooter ammo counts; `AnimationManager` handles pop/recoil tweens. |
| **Shooter Queue (Zone 3)** | Purple pill track behind front row; centered columns (2 cols in `frame_01_39_8`, 5 cols in `frame_00_25_9`); back rows dimmed; golden padlock on locked column. | `QueueView.ts` renders centered queue columns, front-row highlight, dimmed back rows, and padlock overlay. |
| **Bottom Booster Dock** | Floating blue pill bar with 4 boosters (Magnet, Hammer, Wand, Jack-in-the-box) + Settings gear; red/green count badges (`1`, `+`). | `BoosterDockView.ts` renders Magnet, Hammer, Shuffle/Wand, and Settings gear. |

---

## 3. Evidence References

- `docs/evidence/frame_00_25_9_diagonal_and_gaps.png` — Level 14 start/mid-game: 5-column queue, 2×2 blocks (`20`), locked/greyed-out 4th booster (Jack-in-the-box), top HUD layout.
- `docs/evidence/frame_00_39_9_slot_pop_at_ammo_0.png` — Level 14 active firing: white projectile trail beam, cube shatter shards, shooter tilting & popping out of slot 2 at ammo `0`.
- `docs/evidence/frame_01_23_8_counter_reaches_0.png` — Level 14 near completion: counter `42`, multiple simultaneous colored projectile trails, yellow & white shooters popping/tilting.
- `docs/evidence/frame_01_39_8_2col_queue_padlock.png` — Level 15: 2-column centered queue, golden padlock on right column, 3 tall golden keys on board.
- `docs/evidence/badge_timeline.png` — Shooter ammo badge sequence (`20` → `0` / pop).

---

## 4. Missing Functionality

1. **4th Booster (Jack-in-the-box / Mystery Box)** *(High)*: Visible in all 4 gameplay screenshots in the 4th dock slot (greyed out in `frame_00_25_9`, active with red `1` badge in `frame_00_39_9`, `frame_01_23_8`, `frame_01_39_8`). Not implemented in `boosterConfig.ts` or `BoosterDockView.ts`.
2. **Shop, Leaderboard, and Team Screens** *(Medium)*: Bottom navigation tabs exist in `StitchNavChrome.ts`, but have no backing scenes.

---

## 5. Visual Mismatches

1. **Key Sprite Proportions** *(Medium)*: Original keys (`frame_01_39_8_2col_queue_padlock.png`) are tall golden keys spanning ~2 cells vertically; current `BoardView.ts` renders a smaller key badge inside a single cell.
2. **Booster Dock 4th Slot** *(Medium)*: Original shows 4 boosters + Settings gear (5 circles total); current `BoosterDockView.ts` omits the Jack-in-the-box booster.
3. **2×2 Block Rim & Bevel** *(Low)*: Original 2×2 blocks (`20`) have a distinct segmented metallic/plastic frame around the outer edge.

---

## 6. Animation & Interaction Mismatches

1. **Shooter Recoil & 0-Ammo Pop** *(Medium)*: Original shooters tilt/rotate toward their target while firing and perform a spin-pop exit when ammo hits `0` (`frame_00_39_9`, `frame_01_23_8`). Current `SlotTrayView.ts` has simpler scale/fade transitions.
2. **Projectile Trail Beams** *(Low)*: Original bullets leave a glowing tapered comet trail (`frame_00_39_9`, `frame_01_23_8`).

---

## 7. Severity Summary & Implementation Status

| Priority | Severity | Item | Status |
|---|---|---|---|
| 1 | **High** | 4th Booster (Jack-in-the-box) visual slot in `BoosterDockView.ts` (locked/non-interactive) | **Implemented** |
| 2 | **Medium** | Shooter recoil tilt & 0-ammo spin-pop animation in `SlotTrayView.ts` | **Implemented** |
| 3 | **Medium** | 2-cell tall golden key proportions in `BoardView.ts` | **Implemented** |
| 4 | **Medium** | Implement or hide Shop / Leaderboard / Team tabs in `StitchNavChrome.ts` | Deferred (out of scope) |
| 5 | **Low** | Tapered comet trails in `BulletView.ts` and segmented rim bevels on 2×2 blocks in `BoardView.ts` | **Implemented** |

---

## 8. Unverified Reference Details

The `docs/evidence/` directory contains **gameplay** screenshots only (Levels 14 and 15). The following screens have **no** reference screenshots in `docs/evidence/` and therefore cannot be verified against the original app from local evidence:
- Loading Screen
- Home Screen
- Level Selection Screen
- Victory / Defeat / Pause Modals
- Shop / Leaderboard / Team Screens
- Exact Jack-in-the-box booster mechanic (visual icon is confirmed; exact gameplay effect is unverified in `docs/evidence/`).

---

## 9. Confirmed Merge Architecture
- **Shooter-Tray Merging**: **Enabled**. When three same-color shooters occupy the 5-slot tray (`SlotTrayModel.mergeThreeSameColorShooters`), they merge into one shooter with combined remaining ammo, freeing two tray slots (`SHOOTERS_MERGED`).
- **Board-Disc Auto-Merging**: **Permanently Disabled by Design**. Matching cubes/discs on the board remain independent on every level (including Level 11+), and Magnet activations do not trigger board-disc merging.
