# Technical Architecture: Blast Game

## 1. System Overview

Blast Game is implemented in **TypeScript** using **PixiJS v8** and bundled with **Vite**. The architecture enforces strict separation between deterministic gameplay logic and visual presentation.

```
┌────────────────────────────────────────────────────────┐
│                   PIXIJS v8 APPLICATION                │
│       (540x960 Logical Viewport, Contain-Fit Scaled)   │
├────────────────────────────────────────────────────────┤
│  Presentation Layer (Rendering / View Components)      │
│   ├── BoardView (Static 10x10 Top Grid, Cube Pops)     │
│   ├── SlotTrayView (5 Active Launch Slots & Animators) │
│   ├── QueueView (Bottom Shooter Queue, Dynamic Width)  │
│   ├── BulletStreamView (Kinetic Upward Bullet Stream)  │
│   └── HUDView (Level Title, Cube Counter, Dialogs)     │
├────────────────────────────────────────────────────────┤
│  Deterministic Core State & Rules (Zero Rendering Code)│
│   ├── BoardModel (Matrix of Cubes, Exposure Queries)   │
│   ├── SlotTrayModel (5 Active Slots, Firing State)     │
│   ├── QueueModel (Unblocked Head-of-Column Selection)  │
│   └── GameController (Turn Flow, Win/Lose Resolution)  │
├────────────────────────────────────────────────────────┤
│  Infrastructure & App Services                         │
│   ├── ViewportManager (Contain-Fit Math, Window Resize)│
│   ├── AudioService (Web Audio Procedural Synthesizer)  │
│   └── StorageService (LocalStorage Save Data)          │
└────────────────────────────────────────────────────────┘
```

---

## 2. Viewport & Responsive Resizing

### Contain-Fit Calculation
The logical game world operates at a fixed virtual resolution of **540 × 960** (9:16 portrait).

The viewport scaling follows strict contain-fit geometry:
```typescript
export interface ViewportTransform {
  scale: number;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

export function calculateViewportFit(
  containerWidth: number,
  containerHeight: number,
  logicalWidth = 540,
  logicalHeight = 960
): ViewportTransform {
  const scale = Math.min(
    containerWidth / logicalWidth,
    containerHeight / logicalHeight
  );
  const width = Math.round(logicalWidth * scale);
  const height = Math.round(logicalHeight * scale);
  const offsetX = Math.round((containerWidth - width) / 2);
  const offsetY = Math.round((containerHeight - height) / 2);

  return { scale, width, height, offsetX, offsetY };
}
```

### Display Invariants
- **No Overflow:** `overflow: hidden` on container; `overflow-x: clip` on `html` and `body`.
- **Zero Scrollbars:** The canvas never exceeds browser dimensions.
- **Letterbox & Pillarbox:** Centered horizontally and vertically with letterbox (top/bottom) on ultra-tall devices and pillarbox (left/right) on wider tablet/desktop screens.
- **High-DPI:** `resolution: window.devicePixelRatio || 1`, `autoDensity: true`.

---

## 3. Directory Structure

```text
d:\blast_game\
├── docs\
│   ├── FRONTEND_DESIGN_STANDARDS.md
│   ├── GAME_DESIGN.md
│   ├── GAME_ARCHITECTURE.md
│   └── DEVELOPMENT_ROADMAP.md
├── src\
│   ├── core\                      # Deterministic logic (Zero PixiJS dependencies)
│   │   ├── types.ts               # ColorId, CubeData, ShooterData, LevelConfig
│   │   ├── config.ts              # Config flags (Targeting, Gravity, Jam rules)
│   │   ├── BoardModel.ts          # Matrix, target exposure, static grid
│   │   ├── SlotTrayModel.ts       # 5 slots, firing eligibility, ammo
│   │   ├── QueueModel.ts          # Dynamic columns, head-block accessibility
│   │   └── GameController.ts      # Coordination, win & jam detection
│   ├── rendering\                 # PixiJS v8 display components
│   │   ├── ViewportManager.ts     # Pure contain-fit math and resize handler
│   │   ├── GameApp.ts             # PixiJS Application bootstrap & error fallback
│   │   ├── BoardView.ts           # Procedural cube graphics & pop animations
│   │   ├── SlotTrayView.ts        # 5 slot frames & shooter blocks
│   │   ├── QueueView.ts           # Queue columns with numeric ammo text
│   │   ├── BulletStreamView.ts    # Lightweight projectile particles
│   │   └── HUDView.ts             # Level title, remaining cubes counter
│   ├── services\                  # App services
│   │   ├── AudioService.ts        # Web Audio procedural sound synthesis
│   │   └── StorageService.ts      # LocalStorage progress persistence
│   └── main.ts                    # Application bootstrap
├── tests\                         # Vitest unit test suites
│   └── viewport.test.ts           # Pure math tests for contain-fit scaling
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 4. Unresolved Mechanics & Configuration Flags

All unresolved mechanics are explicitly placed behind typed configuration options in `src/config/gameConfig.ts`:

```typescript
export interface GameEngineConfig {
  /** 'board-wide': shooters target any exposed match; 'lane-bound': vertical column only */
  targetingMode: 'board-wide' | 'lane-bound';
  /** false: cubes remain static with gaps (video confirmed); true: columns drop with gravity */
  boardGravity: boolean;
  /** Priority rule when multiple matching cubes are exposed */
  targetSelection: 'lowest-y' | 'closest-distance' | 'left-to-right';
  /** How jam loss is triggered (unresolved in reference video; config-gated) */
  jamRule: 'all-slots-blocked' | 'loss-on-no-moves';
  /** Whether empty queue + empty slots with remaining cubes causes loss */
  ammoExhaustionLoss: boolean;
  /** Projectile fire rate per active shooter (provisional default: 5, measured: ~5.4) */
  fireRatePerSec: number;
  /** In-flight retargeting if cube is destroyed mid-air */
  inFlightRetarget: boolean;
  /** Multiple shooters of same color contention policy ('independent' approved) */
  contentionPolicy: 'independent' | 'distribute' | 'first-claims';
  /** Speed of bullets in tiles per second */
  bulletSpeedTilesPerSec: number;
  /** Number of active shooter slots in tray */
  slotCapacity: number;
  /** Rule for unlocking padlocked queue columns */
  lockedColumnUnlock: 'per-key-count' | 'all-keys-cleared';
  /** When mystery shooter reveals true color */
  mysteryReveal: 'on-predecessor-dispatch' | 'on-reach-head';
  /** Semantics of HUD counter: total HP vs remaining cells vs destruction work */
  counterSemantics: 'total-hp' | 'remaining-cells' | 'destruction-work';
}

export const DEFAULT_GAME_CONFIG: Readonly<GameEngineConfig> = Object.freeze({
  targetingMode: 'board-wide',
  boardGravity: false,
  targetSelection: 'lowest-y',
  jamRule: 'all-slots-blocked',
  ammoExhaustionLoss: true,
  fireRatePerSec: 5,
  inFlightRetarget: true,
  contentionPolicy: 'independent',
  bulletSpeedTilesPerSec: 12,
  slotCapacity: 5,
  lockedColumnUnlock: 'all-keys-cleared', // Approved default: 'all-keys-cleared' | 'per-key-count'
  mysteryReveal: 'on-predecessor-dispatch',
  counterSemantics: 'total-hp',
});
```

---

## 5. Level Data Architecture

Levels define their own queue geometry and board layouts without hardcoding:

```typescript
export interface LevelData {
  id: number;
  name: string;
  totalCubes: number;
  board: {
    columns: number; // e.g. 10
    rows: number;    // e.g. 10
    grid: (CubeDef | null)[][];
  };
  queue: {
    columnCount: number; // e.g. 4 or 5
    stackDepth: number;  // e.g. 3 or 4
    stacks: ShooterDef[][];
  };
}
```

---

## 6. Testing Strategy

- **Vitest:** Headless unit test runner in Node.js environment.
- **Milestone 1 Testing:** Pure mathematical unit tests verifying `calculateViewportFit` across extreme aspect ratios (mobile tall 390x844, ultrawide 1920x1080, square 800x800).
- **Future Milestone Testing:** Pure headless unit tests for deterministic models (`BoardModel`, `SlotTrayModel`, `QueueModel`) with zero DOM or WebGL mocks.
