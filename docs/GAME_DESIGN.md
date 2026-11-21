# Game Design Specification: Blast Game

> **Reference Application:** *This is Blast!* / *Blast Jam* (`com.kiragan.blastjam`) by VOODOO / Kiragan Games.  
> **Empirical Evidence Base:** Official Google Play Store listing and verified gameplay video recording of Level 14 & Level 15 (`Record_2026-11-20-06-55-47_(1).mp4`), with frame provenance extracted to [docs/evidence/](file:///D:/blast_game/docs/evidence/).  
> **Target Platform:** Browser (HTML5 Canvas via PixiJS v8).  
> **Orientation:** Portrait (540x960 logical viewport, contain-fit).

---

## 1. Classification of Game Mechanics & Evidence Provenance

Every mechanic is strictly classified into one of four classes:
1. **Confirmed:** Directly observed and backed by extracted reference frames from the Level 14/15 gameplay video or official Google Play store assets.
2. **Unresolved:** Ambiguous or unobserved in gameplay (e.g. loss conditions not triggered); candidate behaviors documented.
3. **Configurable Prototype Assumption:** Governed by an explicit configuration key with a provisional default in `src/config/gameConfig.ts`.
4. **Original Proposed Feature:** Deliberate original addition for this project.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 MECHANIC CLASSIFICATION                                │
├──────────────────────────┬─────────────────┬───────────────────────────────────────────┤
│ Mechanic                 │ Status          │ Empirical Basis / Config Key              │
├──────────────────────────┼─────────────────┼───────────────────────────────────────────┤
│ Portrait Orientation     │ Confirmed       │ [frame_00_25_9_diagonal_and_gaps.png]     │
│ 5 Active Shooter Slots   │ Confirmed       │ [frame_00_25_9_diagonal_and_gaps.png]     │
│ Top Mosaic Board         │ Confirmed       │ Level 14: 10x10 visible grid face         │
│ Shooter Badge (Ammo 20)  │ Confirmed (Obs) │ Shooter badge shows "20" in queue/tray    │
│ Shooter Pop on Zero Ammo │ Confirmed       │ [frame_00_39_9_slot_pop_at_ammo_0.png]    │
│ Board-Wide Targeting     │ Confirmed       │ [frame_00_25_9_diagonal_and_gaps.png]     │
│ Static Board (No Gravity)│ Confirmed       │ [frame_00_25_9_diagonal_and_gaps.png],    │
│                          │                 │ [frame_00_39_9_slot_pop_at_ammo_0.png]    │
│ HUD Target Counter       │ Confirmed (Obs) │ [frame_01_23_8_counter_reaches_0.png]     │
│ Keys and Padlocks        │ Confirmed       │ [frame_01_39_8_2col_queue_padlock.png]    │
├──────────────────────────┼─────────────────┼───────────────────────────────────────────┤
│ Jam Lose Condition       │ Unresolved      │ Instant 5-slot block vs No-progress check │
│ Soft-Lock Loss Rule      │ Unresolved      │ Empty queue + empty slots + board alive   │
│ Target Priority Rule     │ Unresolved      │ Lowest-Y vs Closest vs Left-to-Right      │
│ Progress Bar Semantics   │ Unresolved      │ Level 14 counter vs Level 357 fill bar    │
│ In-Flight Retargeting    │ Unresolved      │ Cube destroyed while bullet is in flight  │
│ Bullet Contention Policy │ Unresolved      │ Independent selection vs Distributed      │
│ Board Depth / Structure  │ Unresolved      │ H1 (Layers) vs H2 (Multi-hit) vs H3 (Work)│
│ Numeric Obstacle HP      │ Confirmed (Obs) │ Official Level 102/160 store images;     │
│                          │ (Semantics Unres│ Semantics unresolved (HP vs hits vs work)│
├──────────────────────────┼─────────────────┼───────────────────────────────────────────┤
│ Targeting Mode           │ Config Prototype│ `config.targetingMode = 'board-wide'`     │
│ Board Gravity            │ Config Prototype│ `config.boardGravity = false`             │
│ Target Selection Rule    │ Config Prototype│ `config.targetSelection = 'lowest-y'`     │
│ Jam Detection Rule       │ Config Prototype│ `config.jamRule = 'all-slots-blocked'`    │
│ Ammo Exhaustion Loss     │ Config Prototype│ `config.ammoExhaustionLoss = true`        │
│ In-Flight Retargeting    │ Config Prototype│ `config.inFlightRetarget = true`          │
│ Contention Policy        │ Config Prototype│ `config.contentionPolicy = 'independent'` │
│ Fire Rate                │ Config Prototype│ `config.fireRatePerSec = 5` (~5.39 ammo/s)│
│ Counter Semantics        │ Config Prototype│ `config.counterSemantics = 'total-hp'`    │
│ Padlock Unlock Rule      │ Config Prototype│ `config.lockedColumnUnlock = 'all-keys'`  │
│ Mystery Reveal Rule      │ Config Prototype│ `config.mysteryReveal = 'on-pred-disp'`   │
│ Queue Geometry           │ Level Config    │ `level.queue.columns`, `level.queue.depth`│
│ Board Dimensions         │ Level Config    │ `level.board.columns`, `level.board.rows` │
├──────────────────────────┼─────────────────┼───────────────────────────────────────────┤
│ Procedural Vector Theme  │ Original Feature│ High-contrast Taste palette, no AI slop   │
│ Tactile Motion Curves    │ Original Feature│ Emil Kowalski `--ease-out`, 0.97 press    │
│ Web Audio Sound Engine   │ Original Feature│ Procedural sound synthesis (zero assets)  │
└──────────────────────────┴─────────────────┴───────────────────────────────────────────┘
```

### 1.1 Empirical Evidence & Reference Frames
- **Frame 00:25.9** ([frame_00_25_9_diagonal_and_gaps.png](file:///D:/blast_game/docs/evidence/frame_00_25_9_diagonal_and_gaps.png)):
  - **Cross-board diagonal targeting:** Slot 2 Yellow shooter fires diagonally across the board into Column 8.
  - **Top-anchored static grid without gravity:** Disintegrated cubes leave persistent open gaps; remaining cubes do not drop downward.
- **Frame 00:39.9** ([frame_00_39_9_slot_pop_at_ammo_0.png](file:///D:/blast_game/docs/evidence/frame_00_39_9_slot_pop_at_ammo_0.png)):
  - **Slot clearance on ammo 0:** Once a shooter's ammo reaches 0, it pops out and the slot is immediately freed. Gaps on the board remain static.
- **Frame 01:23.8** ([frame_01_23_8_counter_reaches_0.png](file:///D:/blast_game/docs/evidence/frame_01_23_8_counter_reaches_0.png)):
  - **Level Victory:** The top-right target counter reaches `0`, triggering the victory screen.
- **Frame 01:39.8** ([frame_01_39_8_2col_queue_padlock.png](file:///D:/blast_game/docs/evidence/frame_01_39_8_2col_queue_padlock.png)):
  - **Queue geometry & Padlocks:** Level 15 features a 2-column queue with a locked column bearing a padlock, unlocked via golden keys collected from the board.
- **Ammunition Depletion Timeline** ([badge_timeline.png](file:///D:/blast_game/docs/evidence/badge_timeline.png)):
  - Shows 20 ammo countdown frames across the 3.71s stream duration.

### 1.2 Resolution of Inconsistencies & Unresolved Mechanics
1. **The 543-Counter vs 10x10 Board Hypotheses (Gating BoardView Design):**
   - In Level 14, the board front face displays a 10x10 visible grid (100 cells), while the top-right HUD counter reads `543`.
   - Three candidate hypotheses explain this discrepancy:
     - **H1 (Layered Board):** Destroying a surface cube reveals a different cube beneath in depth. Status: **Unresolved** (earlier 3D voxel claims are downgraded to unverified pending unambiguous frame evidence).
     - **H2 (Multi-Hit Targets):** Visible targets require multiple hits before destruction. Status: **Unresolved** (requires direct hit-state evidence).
     - **H3 (Destruction Work):** Counter represents total remaining destruction work/HP rather than cell count. Status: **Unresolved**.
   - **Resolution & Prototype Decision:** The pure 2D `BoardModel` is preserved as the provisional prototype. Disputed counter semantics are placed behind `config.counterSemantics: 'total-hp' | 'remaining-cells' | 'destruction-work'` (provisional default: `'total-hp'`). No 3D depth dimension is introduced into the core without verified frame proof.

2. **Shooter Ammo Badge vs Obstacle Badges & Measured Fire Rate:**
   - **Shooter Ammo Badge (Confirmed):** Shooter blocks in the queue and tray display numeric badges (e.g. "20"), decrementing with each shot fired until reaching 0.
   - **Numbered Board Blocks (Confirmed Observation; Semantics Unresolved):** Numbered badges on board blocks are **Confirmed** from direct observation in official Level 102 and Level 160 still images. Their semantics remain **Unresolved** (e.g. whether the badge represents hit points, damage resistance, or hits required). The absence of visible badges in Level 14 does not invalidate the Level 102/160 evidence.
   - **Measured Depletion Rate & Fire Rate Assumption:** Video analysis of Slot 2 Yellow shooter stream (36.2s to 39.9s) reveals that 20 ammo units were depleted across 119 frames at 32.08 FPS (elapsed time: 3.71s), yielding an observed ammunition-depletion rate of **~5.39 ammo/sec**. `config.fireRatePerSec = 5` is a **Configurable Prototype Assumption** approximating this observed depletion rate (assuming 1 ammo = 1 projectile). This does not represent confirmed individual ball impact timestamps or prove chest HP.

3. **Shooter Jam Rule (Unresolved / Config-Gated):**
   - In the reference gameplay video, the player plays adeptly and never fills all 5 slots with unmatchable shooters, so a Jam Game Over screen is never directly observed.
   - Therefore, Shooter Jam is classified as **Unresolved** and implemented under the configurable prototype assumption `config.jamRule = 'all-slots-blocked'`.

4. **Contention Policy:**
   - Multiple shooters of the same color select targets **independently** (`config.contentionPolicy = 'independent'`), without global distribution coordination. Each shooter evaluates exposed targets matching its color based on `config.targetSelection`. Supported alternative: `'distribute'`.

5. **Padlock & Mystery Reveal Rules:**
   - **Locked Columns:** Governed by `config.lockedColumnUnlock: 'all-keys-cleared' | 'per-key-count'` (approved default: `'all-keys-cleared'`).
   - **Mystery Reveal:** Governed by `config.mysteryReveal: 'on-predecessor-dispatch' | 'on-reach-head'` (provisional default: `'on-predecessor-dispatch'`).

---

## 2. Verified Core Gameplay Loop

```
┌────────────────────────────────────────────────────────┐
│                   CORE GAMEPLAY LOOP                   │
│                                                        │
│   [ 1. Inspect Top Target Board & Bottom Queue ]       │
│                 │                                      │
│                 ▼                                      │
│   [ 2. Tap Front-Most Unblocked Shooter Block ]        │
│                 │                                      │
│                 ▼                                      │
│   [ 3. Shooter Slides into Available Active Slot (1-5) ]│
│                 │                                      │
│                 ▼                                      │
│   [ 4. Shooter Fires Stream at Reachable Matching Cube ]│
│        (Ammo counts down: 20 ➔ 19 ➔ ... ➔ 0)          │
│                 │                                      │
│                 ▼                                      │
│   [ 5. Target Cube Shatters; Shooter Depletes at 0 ]   │
│        (Slot becomes free when shooter ammo hits 0)    │
│                 │                                      │
│                 ▼                                      │
│   [ 6. Evaluate Board State ]                          │
│        ├── Target counter reaches 0 ──► [ LEVEL WIN ]  │
│        ├── 5 slots full & cannot fire ─► [ SLOT JAM ]   │
│        └── Queue empty & slots empty ──► [ AMMO FAIL ] │
└────────────────────────────────────────────────────────┘
```

1. **Observe:** Player examines the top mosaic board and the front blocks of the bottom queue.
2. **Dispatch:** Player taps an unblocked front shooter block from the queue. It glides into the leftmost vacant slot of the 5 active slots.
3. **Fire:** The shooter in the slot discharges a continuous stream of kinetic projectile balls toward an accessible matching-color target on the board.
4. **Impact:** Each ball contact destroys 1 unit of target block (or decrements obstacle HP) and decrements the shooter's ammo count by 1.
5. **Slot Clearance:** When the shooter's ammo reaches 0, it pops out of the slot with a quick tactile bounce, freeing that slot.
6. **Board Resolution:**
   - **Win:** All target cubes destroyed (`remainingCubes == 0`).
   - **Lose (Jam):** All 5 slots are occupied by shooter blocks that have no reachable matching color on the board.
   - **Lose (Ammo Exhaustion):** Queue is empty, all slots are empty, but target cubes still remain on the board.

---

## 3. Screen Layout & Functional Zones

Logical Viewport: **540 × 960 (Portrait 9:16)**.

```
┌───────────────────────────────────┐  y = 0
│ HUD: [❤ 1]  Level 14   [⚅ 543]   │  y = 0..64
├───────────────────────────────────┤
│                                   │
│       TOP TARGET BOARD            │  y = 70..480
│       10 × 10 Cube Mosaic         │  (Top-anchored, static,
│       [B][B][B][W][W][B][B][B]    │   gaps open as cubes pop)
│       [B][B][W][W][W][W][B][B]    │
│                                   │
├───────────────────────────────────┤
│     ACTIVE SHOOTER TRAY           │  y = 510..600
│     [ 1 ] [ 2 ] [ 3 ] [ 4 ] [ 5 ] │  (5 horizontal slots)
├───────────────────────────────────┤
│                                   │
│     BOTTOM SHOOTER QUEUE          │  y = 630..900
│     Col 1   Col 2   Col 3   Col 4 │  (Columns & depth set
│     [20]    [20]    [20]    [20]  │   by level configuration)
│     [20]    [20]    [20]    [20]  │
│                                   │
└───────────────────────────────────┘  y = 960
```

---

## 4. Unresolved Mechanics & Candidate Behaviors

### 4.1 Targeting: Lane-Bound vs. Board-Wide
- **Empirical Observation:** Video [00:25.9] shows Slot 2 Yellow shooting diagonally right to Column 8 Yellow Chest.
- **Candidate A (Board-Wide):** Any slot can target any accessible matching cube across the full board.
- **Candidate B (Lane-Bound):** Slot `i` only fires vertically into column `i`.
- **Implementation Strategy:** Controlled by `config.targetingMode = 'board-wide'` (provisional default: `'board-wide'`).

### 4.2 Board Gravity
- **Empirical Observation:** Video [00:25.9, 00:39.9, 00:83.8] demonstrates columns do NOT collapse downward; open gaps remain when lower cubes are destroyed.
- **Candidate A (Static Top-Anchored):** Cubes remain in fixed grid cells. No falling.
- **Candidate B (Column Gravity):** Cubes drop when cubes below are cleared.
- **Implementation Strategy:** Controlled by `config.boardGravity = false` (provisional default: `false`).

### 4.3 Target Selection with Multiple Matching Cubes
- **Candidate A (Lowest Y):** Target the cube with the highest row index (closest to shooter slots).
- **Candidate B (Closest Distance):** Target the nearest matching cube by Euclidean distance.
- **Candidate C (Left-to-Right):** Scan columns 0 to 9, picking the first exposed match.
- **Implementation Strategy:** Controlled by `config.targetSelection = 'lowest-y'` (provisional default: `'lowest-y'`).

### 4.4 Jam Rule (5 Occupied Slots)
- **Candidate A (All-Slots-Blocked):** Game over triggers when all 5 slots are filled and none of the 5 shooters have a matching exposed cube on the board.
- **Candidate B (No-Progress Timer):** Game over triggers if all 5 slots are full and no damage occurs for a grace period (e.g. 3.0s).
- **Implementation Strategy:** Controlled by `config.jamRule = 'all-slots-blocked'` (provisional default: `'all-slots-blocked'`).

### 4.5 Soft-Lock Loss Condition
- **Candidate A (Ammo Exhaustion):** If queue is empty, active slots are empty, and board still has cubes, game over triggers immediately.
- **Candidate B (Level Design Invariant):** Enforce that total level ammo strictly exceeds total cube health.
- **Implementation Strategy:** Controlled by `config.ammoExhaustionLoss = true` (provisional default: `true`).

### 4.6 Bullet Contention (Two Shooters of Same Color)
- **Candidate A (Independent - Approved Default):** Each shooter evaluates exposed matching targets independently using `targetSelection` without cross-shooter coordination. Multiple same-color shooters may fire upon the same target simultaneously.
- **Candidate B (Distribute):** Shooters coordinate to cycle through distinct accessible matching cubes.
- **Candidate C (First-Claims):** First shooter locks onto target until destroyed; second shooter picks next.
- **Implementation Strategy:** Controlled by `config.contentionPolicy = 'independent'` (approved default: `'independent'`).

### 4.7 In-Flight Retargeting
- **Candidate A (Retarget in flight):** If a target is destroyed while a bullet is mid-air, the bullet curves/redirects to the next valid match.
- **Candidate B (Impact empty):** The bullet travels to original coordinate and despawns.
- **Implementation Strategy:** Controlled by `config.inFlightRetarget = true` (provisional default: `true`).

---

## 5. Animation Duration Ceiling (Tiered Scale)

All motion strictly complies with the unified tiered scale from `FRONTEND_DESIGN_STANDARDS.md`:

```
┌──────────────────────────────────────┬───────────────────────┐
│ Interaction Type                     │ Duration Budget       │
├──────────────────────────────────────┼───────────────────────┤
│ Button Press / Micro-feedback        │ 100ms – 160ms         │
│ Tooltips & Small Status Badges       │ 125ms – 200ms         │
│ Shooter Block Slide to Slot          │ 180ms – 220ms         │
│ Shooter Block Pop at Zero Ammo       │ 140ms – 180ms         │
│ Cube Shatter Disintegration          │ 120ms – 150ms         │
│ Standard UI Modals / Dialogs         │ 200ms – 300ms         │
│ Bottom Sheets / Drawers (Exception)  │ Up to 400ms           │
└──────────────────────────────────────┴───────────────────────┘
```
*Easing:* `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`. No `ease-in`.

---

## 6. Visual & Audio Direction

- **Visuals:** Procedural vector rendering using PixiJS Graphics for the prototype (zero external image assets, zero loading latency).
- **Color Palette (`:root` tokens):**
  - Background Neutral: `#0c1017`
  - Playfield Frame: `#182232` with 1px border `#26354d`
  - Colors: Amber `#f59e0b`, Ruby `#ef4444`, Cobalt `#3b82f6`, Emerald `#10b981`, Violet `#8b5cf6`, White `#f8fafc`, Dark Slate `#334155`.
- **Audio:** Native Web Audio API synthesis for clicks, rapid projectile streams, and victory fanfare.
