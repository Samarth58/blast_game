# Frontend Design Standards & The Four-Skill Workflow

> **Project:** Blast Game (`d:\blast_game`)  
> **Status:** Active & Mandatory  
> **Scope:** Every frontend screen, page, component, redesign, and UI modification.

---

## 1. System Overview & The Four Skills

Every frontend task in this project must follow a unified, high-craft design and engineering process governed by four specialized skills. These skills are complementary and must be engaged from the very beginning of the design process, not as an afterthought or superficial finishing pass.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        THE FOUR FRONTEND SKILLS                         │
├─────────────────────┬───────────────────┬──────────────────────────────┤
│ Skill               │ Core Focus        │ Primary Responsibility       │
├─────────────────────┼───────────────────┼──────────────────────────────┤
│ 1. Taste            │ Visual Direction  │ Aesthetic identity, tailored │
│    (design-taste)   │ & Composition     │ palettes, typography, layout │
├─────────────────────┼───────────────────┼──────────────────────────────┤
│ 2. Impeccable       │ UI/UX Craft &     │ Hierarchy, spacing rhythm,   │
│    (impeccable)     │ Consistency       │ accessibility, ergonomics    │
├─────────────────────┼───────────────────┼──────────────────────────────┤
│ 3. Emil Kowalski    │ Micro-Motion &    │ Intentional transitions,     │
│    (emil-design-eng)│ Interaction       │ spring physics, responsiveness│
├─────────────────────┼───────────────────┼──────────────────────────────┤
│ 4. Hallmark         │ Anti-Slop &       │ Originality, constraint floor│
│    (hallmark)       │ Originality       │ elimination of generic AI UI │
└─────────────────────┴───────────────────┴──────────────────────────────┘
```

### Skill 1: Taste Skill (`design-taste-frontend`)
- **Authority:** Visual direction, aesthetic distinction, and layout composition.
- **Responsibilities:**
  - Establish a distinct visual identity tailored to the specific business/product context.
  - Reject default, templated aesthetics and predictable SaaS boilerplate.
  - Create purposeful color harmonies and typographic pairings rooted in design history and trade context.
  - Ensure equal edges, balanced proportions, and deliberate screen composition.
  - Prioritize real material: authentic product UI, real imagery, or purposeful stand-in slots.

### Skill 2: Impeccable Skill (`impeccable`)
- **Authority:** Professional UI/UX standards, design system hygiene, and user ergonomics.
- **Responsibilities:**
  - Define clear page structure and component hierarchy.
  - Enforce consistent 4px/8px spatial rhythm and typographic scale.
  - Maintain absolute consistency across components and application surfaces.
  - Guarantee responsive layout behavior from mobile (390px) to ultrawide (1920px+).
  - Enforce WCAG AA accessibility standards, contrast ratios, and keyboard navigation.
  - Ruthlessly prune redundant UI clutter, unnecessary cards, and cognitive noise.

### Skill 3: Emil Kowalski Skill (`emil-design-eng`, `animate`, `review-animations`)
- **Authority:** Interaction polish, animation decision frameworks, and micro-interactions.
- **Responsibilities:**
  - Apply the **Animation Decision Framework**: frequency gating (never animate keyboard shortcuts or 100+/day actions) and purpose validation.
  - Design tactile, responsive feedback (e.g., button press `:active` with `transform: scale(0.97)`).
  - Enforce hardware-accelerated transforms (`transform`, `opacity`) and avoid layout thrashing (`width`, `height`, `top`, `left`).
  - Implement custom, punchy easing curves (`cubic-bezier(0.23, 1, 0.32, 1)`); never use sluggish `ease-in` for entrances.
  - Never animate from `scale(0)` (start from `scale(0.95)` with `opacity: 0`).
  - Anchor popover origins to triggers; keep modals viewport-centered.
  - Keep UI durations strictly under 300ms; provide mandatory `prefers-reduced-motion` fallbacks.

### Skill 4: Hallmark AI Slop Skill (`hallmark`)
- **Authority:** Elimination of generic AI-generated tropes, template clichés, and visual bloat.
- **Responsibilities:**
  - Enforce **The Hallmark Floor**:
    - No purple-to-blue gradients.
    - No cards nested inside cards.
    - No emoji used as feature icons.
    - No tracked all-caps or small-caps labels/eyebrows.
    - No invented metrics, testimonials, or fake logo walls.
    - No `transition: all`.
    - Instant `:focus-visible` on all interactive elements.
    - `overflow-x: clip` on `html` and `body` (never `hidden` or `100vw`).
  - Keep screens concise: target ~80 visible words per screen, headline ≤ 7 words, single sentence ≤ 12 words.
  - Ensure the container is capped and centered (measure does not stretch uncontrollably on ultrawide).

---

## 2. Mandatory 7-Step Frontend Workflow

Every frontend request—whether creating a new screen, refactoring a page, or styling a single component—must follow these seven steps in sequence:

```
[ Step 1: Understand ]
       │
       ▼
[ Step 2: Establish Visual Direction (Taste) ]
       │
       ▼
[ Step 3: Structure the Interface (Impeccable) ]
       │
       ▼
[ Step 4: Design Interactions (Emil Kowalski) ]
       │
       ▼
[ Step 5: Challenge Generic Design (Hallmark) ]
       │
       ▼
[ Step 6: Implement Clean Code ]
       │
       ▼
[ Step 7: Test, Verify & Review ]
```

### Step 1: Understand
- Review existing codebase, active tokens, component library, and tech stack.
- Clarify the core user job: what does the visitor come to accomplish?
- Catalog real material available (logos, product data, screens, numbers). Note what is absent.
- Identify existing functionality that must be strictly preserved without regression.

### Step 2: Establish Visual Direction (Taste)
- Determine the visual world: typography pairing, surface treatments, palette hierarchy.
- Establish the visual signature: the one memorable element that anchors the surface.
- Avoid default generic templates; select an intentional aesthetic mood tailored to the application.

### Step 3: Structure the Interface (Impeccable)
- Lay out the macro-structure: navigation chrome, primary content view, action clusters.
- Establish consistent spacing grids and typographic scale.
- Organize information to minimize cognitive load; let hierarchy communicate rather than redundant text.
- Ensure semantic HTML tags (`main`, `nav`, `header`, `section`, `article`, `button`).

### Step 4: Design Interactions (Emil Kowalski)
- Filter interactions through the Frequency Gate: will this action occur 100+ times/day? If yes, keep it instant.
- Select proper properties (`transform`, `opacity` only).
- Define `:hover`, `:active`, and `:focus-visible` states for every pressable element.
- Plan loading, empty, and state-transition states.

### Step 5: Challenge Generic Design (Hallmark)
- Conduct an anti-slop audit against the Hallmark Floor:
  - Does this look like an uninspired AI template?
  - Are there unnecessary cards, borders, or decorative badges?
  - Are there redundant subheadings or robotic marketing copy?
  - Can the interface achieve the same outcome with fewer elements?
- Prune clutter and refine weak design decisions before writing code.

### Step 6: Implement
- Write clean, modular, semantic, and maintainable code.
- Declare colors, fonts, and radii as CSS custom properties (`:root` tokens).
- Maintain single responsibility per component and avoid duplicate styles.
- Preserve existing state management, routing, and props interfaces.

### Step 7: Test and Review
- Test responsive viewports: 390px (Mobile), 768px (Tablet), 1024px (Laptop), 1440px (Desktop), 1920px (Ultrawide).
- Test all interactive states: default, hover, active, focus, disabled, error.
- Verify keyboard accessibility (Tab, Enter, Space, Escape) and screen reader labels.
- Verify zero console warnings, errors, or horizontal overflow issues.

---

## 3. Mandatory Content & Heading Rules

### The Core Principle
Headings must be clear, concise, and purposeful. **Do not automatically place a subtitle, subheading, definition, or descriptive paragraph beneath every heading.**

### The Decision Rule
> **If the heading communicates the purpose clearly on its own, STOP. Do not add supporting text.**  
> Add supporting text only if the user genuinely cannot proceed or understand the context without it.

### Content Guardrails
1. **No Redundant Echoes:** Never repeat the heading's meaning in a weaker sentence below it.
   - *Bad:* 
     ### High Scores
     View the top scores achieved by players in the game.
   - *Good:*
     ### High Scores
2. **No Obvious Action Explanations:** Never explain what standard buttons do (e.g., "Click Save to save your changes").
3. **No Decorative Eyebrows:** Do not add tracked uppercase tags (e.g., `OVERVIEW`, `SETTINGS`) above headings unless strictly functioning as a categorical taxonomy.
4. **Target Word Budgets:** Maximize visual clarity with minimal words. Let typography, alignment, and spacing provide the structure.

---

## 4. Visual & Layout Standards

1. **Tokens First:** All colors, font families, line heights, and radii must resolve through design tokens (`tokens.css` or `:root`). Never hardcode arbitrary hex codes in components.
2. **Horizontal Overflow Rule:**
   ```css
   html, body {
     overflow-x: clip; /* Never hidden, never 100vw */
   }
   ```
3. **Container Boundaries:** Max container widths must be capped and centered (e.g., `max-w-6xl` or `1280px`). On ultrawide displays (1920px+), gutters expand while content measure remains comfortable to read.
4. **Grid Tracks with Imagery:** Any grid track containing images must use `minmax(0, 1fr)` to prevent layout blowouts.
5. **Card Restraint:** Do not place cards inside cards. Group information using subtle background tint shifts, dividing lines, or white space instead of nested rounded boxes.

---

## 5. Animation & Interaction Specifications

Follow Emil Kowalski's engineering standards:

### 1. Easing Curves
```css
:root {
  /* Fast, responsive entrance for UI elements */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  /* Natural movement across screen */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  /* Drawer and sheet physics */
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
}
```
*Rule: Never use `ease-in` for UI entrances—it causes sluggish first-frame latency.*

### 2. Durations
- Button press / micro-feedback: **100ms – 160ms**
- Tooltips / small dropdowns: **125ms – 200ms**
- Modals / Drawers: **200ms – 300ms** (max 400ms for large sheets)
- Standard UI rule: **All interactive UI transitions must complete in under 300ms.**

### 3. Button Press Feedback
```css
.button-interactive {
  transition: transform 160ms var(--ease-out);
}
.button-interactive:active {
  transform: scale(0.97);
}
```

### 4. Entrances
```css
/* Good: subtle scale with opacity */
.enter-smooth {
  opacity: 0;
  transform: scale(0.96);
  transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out);
}
.enter-smooth[data-state="open"] {
  opacity: 1;
  transform: scale(1);
}
```
*Rule: Never animate from `scale(0)`. Real objects never appear out of nothingness.*

### 5. Reduced Motion
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

---

## 6. Accessibility (A11y) Standards

- **Focus Visibility:** Every button, input, link, and custom interactive element must exhibit an immediate, high-contrast `:focus-visible` ring.
- **Color Contrast:** Minimum 4.5:1 for body copy; minimum 3:1 for large headings against background.
- **Keyboard Traps:** Modals and dialogs must trap focus when open and return focus to the trigger element upon closing with `Escape`.
- **Form Controls:** Every input must have an associated programmatic `<label>` or `aria-label`.

---

## 7. Enforcement & Verification Checklist

Before any frontend modification is marked complete, verify:
- [ ] Has the visual direction been established intentionally (Taste)?
- [ ] Is layout spacing, hierarchy, and typography clean and consistent (Impeccable)?
- [ ] Are interactions snappy, tactile, GPU-accelerated, and under 300ms (Emil Kowalski)?
- [ ] Have generic AI slop tropes (purple gradients, nested cards, redundant subheadings, fake copy) been eliminated (Hallmark)?
- [ ] Are headings free of unnecessary subheadings and filler descriptions?
- [ ] Are `:focus-visible`, keyboard navigation, and reduced-motion states functional?
- [ ] Did the code pass multi-viewport inspection without horizontal overflow?
