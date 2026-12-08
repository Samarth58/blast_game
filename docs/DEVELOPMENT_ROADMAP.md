# Implementation Roadmap: Blast Game

## Overview

Development is partitioned into seven sequential milestones. Core deterministic game logic and playable mechanics precede visual polish, audio synthesis, and secondary levels.

```
M1: Project Setup & PixiJS Viewport (Contain-Fit Scaling)
 └──► M2: Core Deterministic Data Models (Unit Tested)
       └──► M3: Procedural Presentation (Board, Tray, Queue)
             └──► M4: Tap & Dispatch Interaction Flow
                   └──► M5: Bullet Stream & Cube Destruction
                         └──► M6: Game Loop, Win & Jam Detection
                               └──► M7: Polish, Sound & Level Progression
```

---

## Milestone 1: Project Setup & PixiJS Viewport

- **Objective:** Establish the TypeScript build environment, PixiJS v8 Application, pure contain-fit viewport calculations, Vitest test suite, and browser verification across viewports.
- **Implementation Tasks:**
  - Initialize `package.json` with only `pixi.js` (v8), `typescript`, `vite`, and `vitest`.
  - Configure strict `tsconfig.json` and `vite.config.ts`.
  - Implement `src/rendering/ViewportManager.ts` with pure `calculateViewportFit` math.
  - Implement `index.html` with responsive viewport styling adhering to Hallmark standards (`overflow-x: clip`, zero horizontal scrollbars).
  - Initialize PixiJS v8 Application in `src/main.ts` with asynchronous initialization, error try/catch, fallback DOM message if WebGL/WebGPU is unavailable, and contain-fit scaling.
  - Render a procedural test card on the 540x960 logical canvas demonstrating crisp scaling and correct centering.
  - Write pure unit tests in `tests/viewport.test.ts` for viewport math.
  - Verify visually in browser at 390x844 (mobile) and 1920x1080 (desktop), saving screenshots to `artifacts/milestone-1/`.
- **Dependencies:** None.
- **Expected Result:** Clean PixiJS v8 canvas rendering in browser, resizing smoothly without distortion, overflow, or scrollbars.
- **Acceptance Criteria:**
  - `npm run build` succeeds without warnings.
  - `npx tsc --noEmit` passes with 0 errors.
  - `npx vitest run` passes 100% of tests.
  - No horizontal or vertical browser scrollbars on any viewport size.
- **Testing Requirements:** Headless Vitest unit tests for viewport math + browser screenshots at 390x844 and 1920x1080.

---

## Milestone 2: Core Deterministic Data Models & Game Controller

- **Objective:** Build and unit-test the pure mathematical game state models (`BoardModel`, `SlotTrayModel`, `QueueModel`, `GameController`) with zero rendering or DOM dependencies.
- **Implementation Tasks:**
  - Implement typed configuration in `src/config/gameConfig.ts` with validation and approved defaults (`targetingMode: 'board-wide'`, `boardGravity: false`, `targetSelection: 'lowest-y'`, `ammoExhaustionLoss: true`, `jamRule: 'all-slots-blocked'`, `inFlightRetarget: true`, `contentionPolicy: 'independent'`, `lockedColumnUnlock: 'all-keys-cleared'`).
  - Implement `BoardModel`: manages configurable grid/layer matrix, queries exposed cubes per column (unobstructed from bottom), handles hit points/destruction, and preserves static gaps (or column drops if `boardGravity: true`).
  - Implement `SlotTrayModel`: manages exactly 5 active slots, validates shooter assignment, tracks ammo countdown, and frees slots when ammo reaches 0.
  - Implement `QueueModel`: manages waiting shooters with level-configurable column count, stack depth, head-of-column accessibility, locked padlock columns (unlockable by keys), and mystery reveals.
  - Implement `GameController`: pure fixed-step tick function (one 1/60s step, zero wall-clock reads or accumulator in core), discrete bullet simulation, deterministic event emission, and both lose conditions (Slot Jam & Ammo Exhaustion) + Win condition.
  - Write comprehensive Vitest unit test suites covering exposure, ammo depletion, slot pop, jam detection, ammo exhaustion, invalid config validation, and golden replay determinism.
- **Dependencies:** Milestone 1.
- **Expected Result:** 100% test-verified game models operating completely headlessly in Node.js / Vitest with zero PixiJS imports.
- **Acceptance Criteria:**
  - All unit tests pass with exit code 0.
  - Board exposure accurately reflects top-anchored static cubes.
  - Queue correctly restricts dispatching to unblocked head blocks.
  - Jam and ammo exhaustion lose conditions trigger accurately without undefined states.
- **Testing Requirements:** Headless automated unit tests.

---

## Milestone 3: Procedural Presentation of Board, Tray & Queue

- **Objective:** Render the 3 visual zones (Top Target Board, 5 Active Slots, Bottom Queue) using crisp procedural vector graphics.
- **Implementation Tasks:**
  - Implement `BoardView`: renders colored target cubes with rounded corners and top highlights.
  - Implement `SlotTrayView`: renders the 5 slot frames and active shooter states.
  - Implement `QueueView`: renders waiting shooter blocks with color tokens and numeric ammo text.
- **Dependencies:** Milestone 2.
- **Expected Result:** Clear visual layout matching the 3-zone structure.
- **Acceptance Criteria:**
  - Clean spatial rhythm, crisp typography, and high contrast adhering to Taste & Hallmark standards.
- **Testing Requirements:** Visual inspection across viewports.

---

## Milestone 4: Tap & Dispatch Interaction Flow

- **Objective:** Implement touch/click interactions to dispatch unblocked shooter blocks from the queue into available active slots.
- **Implementation Tasks:**
  - Pointer interaction on front-most queue blocks.
  - Smooth translation animation (180ms–220ms with Emil Kowalski ease-out) sliding selected block into first open active slot.
  - If 5 slots are full, trigger subtle shake error feedback without dispatching.
- **Dependencies:** Milestone 3.
- **Expected Result:** Tapping accessible shooter blocks smoothly dispatches them into active slots.
- **Acceptance Criteria:**
  - Only accessible front blocks respond.
  - Blocks slide to open slots without clipping.
- **Testing Requirements:** Manual click test on head vs blocked blocks; slot assignment verification.

---

## Milestone 5: Bullet Stream & Cube Destruction

- **Objective:** Implement upward projectile streams, target hit detection, ammo countdown, and cube disintegration.
- **Implementation Tasks:**
  - Active shooters in slots check for exposed matching-color cubes based on `config.targetingMode`.
  - While target exists, shooter discharges rapid upward bullet stream (~5 bullets/sec).
  - On bullet hit: target cube loses 1 HP; shooter ammo decrements by 1.
  - When target cube is destroyed: 120ms pop animation; cube removed (leaving gap).
  - When shooter ammo reaches 0: 160ms bounce/pop animation; slot freed.
- **Dependencies:** Milestone 4.
- **Expected Result:** Shooters rapidly blast matching cubes, count down ammo, and clear slots upon completion.
- **Acceptance Criteria:**
  - Shooters stop firing if no reachable matching cubes exist.
  - Ammo counts down accurately.
  - Slots open up immediately when ammo reaches 0.
- **Testing Requirements:** Test multi-shooter firing, ammo countdown accuracy, and gap preservation.

---

## Milestone 6: Game Loop, Win & Jam Detection

- **Objective:** Implement complete end-to-end game loop including remaining cube counter, level victory, and slot jam game over.
- **Implementation Tasks:**
  - Implement `HUDView` with Level Name and Remaining Cubes counter (`totalCubes` ➔ 0).
  - Implement Win Condition: All target cubes destroyed ➔ display VICTORY screen with "Continue" button.
  - Implement Lose Condition (Slot Jam - Unresolved / Config-Gated): Governed by `config.jamRule = 'all-slots-blocked'`. When all 5 slots are occupied and none can fire ➔ trigger Game Over dialog with "Retry" button.
  - Implement Ammo Exhaustion Loss: Queue empty + slots empty with cubes remaining ➔ display Game Over.
- **Dependencies:** Milestone 5.
- **Expected Result:** Playable levels with unambiguous win and lose states.
- **Acceptance Criteria:**
  - Victory triggers immediately when cube counter hits 0.
  - Jam detection accurately catches gridlock state.
- **Testing Requirements:** Full playthrough of a test level to verify victory and intentional jam loss.

---

## Milestone 7: Polish, Visual Effects & Final Hardening [COMPLETED & VERIFIED]

- **Objective:** Apply visual polish adhering to Taste and Hallmark standards, Emil Kowalski tactile motion, Web Audio sound effects, and progressive puzzle levels.
- **Implementation Tasks:**
  - Add Emil Kowalski tactile button `:active` scale (`0.96` / `0.97`), hover borders, and smooth 120ms alpha crossfades between scenes.
  - Implement `AudioManager` using Web Audio API synthesis for BGM looping, tap dispatch, rapid bullet fire, cube impacts, explosions, keys, and victory/defeat fanfare.
  - Implement `StorageService` saving level progress, unlocked levels, high scores, and audio preferences to `localStorage` with fallback.
  - Configure Levels 1 through 10 with escalating layouts, multi-HP reinforced blocks, obstacles, keys, padlocks, and mystery blocks.
  - Enforce WCAG AA mobile touch target minimums (88x40px for Level Select, 52x40px for Audio Controls).
  - Lifecycle hardening: clean `destroy({ children: true })` overrides clearing active tweens and recycling pooled particle shards.
- **Verification Status:**
  - 137 unit and integration tests passing across 22 test suites (`npm test`).
  - TypeScript typecheck passing with 0 errors (`npx tsc --noEmit`).
  - Production bundle built cleanly (`npm run build`).
  - Chrome DevTools Protocol verification executed (`scripts/verify-m7-hardening.mjs`): 0 console errors, 49 FPS simulation, 4 screenshots captured.
- **Dependencies:** Milestone 6.
- **Expected Result:** A complete, polished, hardened, and responsive web game ready for player testing.

---

## Milestone 8: Production Build & Release Preparation [COMPLETED & VERIFIED]

- **Objective:** Prepare the PixiJS game for reliable production deployment with subpath support, SPA fallback, Impeccable loading and fallback UI, audio autoplay resilience, and full test/CDP verification.
- **Implementation Tasks:**
  - Configure `vite.config.ts` with `base: './'` for seamless hosting under both domain root (`/`) and arbitrary subpaths (`/blast_game/` or CDN folders).
  - Add production metadata in `index.html`: `theme-color` (`#0b1120`), `description`, SVG favicon data URI to prevent 404s, and mobile safe-area insets (`env(safe-area-inset-*)`).
  - Implement sleek Impeccable `#loading-indicator` styled in dark slate with pulsating spinner, dissolved smoothly after first frame render.
  - Implement dark-themed `#fallback-message` with clear WebGL/WebGPU hardware acceleration troubleshooting guidance and reload action.
  - Add production preview server configuration in `vite.config.ts` (`preview: { port: 4173, host: true }`).
  - Create `tests/audit/Milestone8Production.test.ts` auditing meta tags, build configs, extreme aspect ratio containment, audio unlock lifecycle, and level schema validity.
  - Create `scripts/verify-m8-production.mjs` verifying production build with headless Chrome over CDP at both root `/` and subpath `/blast_game/`.
- **Verification Status:**
  - 142 unit and integration tests passing across 23 test suites (`npm test`).
  - TypeScript typecheck passing with 0 errors (`npx tsc --noEmit`).
  - Production build compiled in 5.80s (`dist/index.html` 4.46 kB, main bundle 397 kB).
  - Chrome DevTools Protocol verification executed over production preview server: 0 console errors, 5 screenshots captured across root, subpath, level select, gameplay, and victory modal.
- **Dependencies:** Milestone 7.
- **Expected Result:** Reliable, deployable static web game package in `dist/` ready for hosting on GitHub Pages, Netlify, Vercel, Cloudflare Pages, S3, or any static HTTP web server.
