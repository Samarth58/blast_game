# Project Guidelines: Blast Game

## Mandatory Four-Skill Frontend Development Workflow

Whenever creating, redesigning, modifying, styling, or auditing any frontend screen, component, page, or user interface in this project, you MUST strictly adhere to the permanent **Four-Skill Frontend Workflow** and the standards documented in [FRONTEND_DESIGN_STANDARDS.md](file:///D:/blast_game/docs/FRONTEND_DESIGN_STANDARDS.md).

Never write frontend code by defaulting to generic, unguided AI templates or superficial styling. Apply all four skills from the initial design phase:

### 1. The Four Required Skills
1. **Taste Skill (`design-taste-frontend`)**: Visual direction, bespoke color harmonies, typographic character, deliberate proportions, and composition. Reject generic templates; let authentic product purpose dictate the aesthetic world.
2. **Impeccable Skill (`impeccable`)**: UI/UX craft, 4px/8px spatial rhythm, visual hierarchy, responsive layout integrity, cognitive simplicity, and WCAG AA accessibility.
3. **Emil Kowalski Skill (`emil-design-eng`, `animate`, `review-animations`)**: Micro-interactions, animation decision framework (frequency & purpose), snappy UI durations (<300ms), custom easing curves (`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`), tactile `:active` button feedback (`transform: scale(0.97)`), origin-aware popovers, and GPU-composited properties (`transform`, `opacity` only).
4. **Hallmark AI Slop Skill (`hallmark`)**: Eliminate generic AI patterns. Enforce the Hallmark Floor: no purple-to-blue gradients, no cards inside cards, no emoji icons, no tracked all-caps eyebrows/labels, no fake numbers or testimonials, `overflow-x: clip` on `html`/`body`, instant `:focus-visible`, and concise screen copy (~80 visible words per screen).

---

### 2. Mandatory 7-Step Workflow for Every Frontend Task
1. **Step 1: Understand** — Inspect existing code, user intent, key actions, and functionality that must remain unbroken.
2. **Step 2: Establish Visual Direction (Taste)** — Define color palette, typography, visual weight, and signature layout before coding.
3. **Step 3: Structure the Interface (Impeccable)** — Establish clean spatial rhythm, component hierarchy, accessibility, and responsive breakpoints.
4. **Step 4: Design Interactions (Emil Kowalski)** — Plan state transitions, hover/active/focus states, and GPU-accelerated motion; omit animations on high-frequency or keyboard actions.
5. **Step 5: Challenge Generic Design (Hallmark)** — Review design against the Hallmark Floor and anti-slop rules; prune redundant cards, borders, and fluff.
6. **Step 6: Implement** — Write clean, maintainable, tokenized code reusing existing components and patterns.
7. **Step 7: Test and Review** — Test mobile (390px), tablet (768px), desktop (1280px/1440px), all interactive states, keyboard navigation, and console errors before completion.

---

### 3. Heading & Content Rules (Zero AI Fluff)
- **Do Not Overuse Headings and Subheadings**: Never automatically add a subtitle, subheading, definition, or explanatory paragraph beneath a heading.
- **Decision Rule**: If the heading communicates its purpose clearly, leave it alone. Include supporting text ONLY when the user genuinely requires additional context to take action.
- **Banned Patterns**: No redundant echo sentences beneath titles, no obvious action explanations (e.g., explaining what "Submit" does), no decorative badge spam, no marketing filler copy.

---

### 4. Enforcement & Integrity
- All four skills must be actively consulted and applied.
- Do not claim a skill was used if its principles were not genuinely integrated into the work.
- Existing gameplay, state logic, and APIs must remain intact during any UI modifications.
