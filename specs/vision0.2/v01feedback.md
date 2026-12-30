The first first overall looks good in functionality. However the workout routines can improved.

Let's add a generated pre made kettlebell routine, the app should give you a daily workout based on the amount of mins of workout the used input, with a guided animation on how the exercise is supposed to look like.

Second, the UI, design looks plain:
# VISION — Habits App UI Redesign (v2 Feedback Specification)

> **Document Type:** UI Vision & V2 Feedback Spec (Spec-Driven Agentic AI Input)  
> **Target Application:** Habits App (`Today`, `Routines`, `Reading`, `Habits`, `History`)  
> **Baseline Version:** V1 (Current UI)  
> **Target Iteration:** V2  
> **Visual Direction:** Steam-Inspired Desktop Client Architecture · **Crimson & Graphite** Theme  
> **Scope:** Layout architecture, color tokens, typography, component states, microcopy, and interaction rules. **No domain or terminology changes.**

---

## 1. Executive Summary

The current UI (V1) functions as a clean technical prototype, but visually reads as a flat internal admin panel rather than a focused daily personal instrument.

**V2 Vision:** Rebuild the UI into a structured, high-craft **desktop-client workspace** inspired by the spatial discipline of Steam’s Library & Detail layout, rendered in a calm **Crimson & Graphite** palette (90% neutral dark graphite surfaces, 10% muted tactical crimson accent). Every element must prioritize immediate daily action (checking off habits, logging kettlebell/reading sessions) while preserving **100% standard habit-tracking terminology** with zero gaming jargon.

---

## 2. Baseline Audit (V1 Feedback)

### Current V1 Baseline Summary
The current V1 `Today` screen uses a light slate-gray canvas with a wrapped white top header (`Habits App`, `Today`, `Routines`, `Reading`, `Habits`, `History`, followed on a second row by `0/14`, `Healthy`, `0.1.0 · production`, and a refresh button) above three vertically stacked, identical white rounded cards: `Today` (containing three nested KPI boxes: `SCHEDULED DONE 0 / 0`, `ACTIVE HABITS 1`, `RECENT LOGS 0`), `Workout` (`Kettlebell`, `Rest day`, `0d streak`, `Best 0d`, `Today: 0 / 15 min`, `+ Log Session`), and `Achievements` (`0 of 14 unlocked`, `View Achievements`).

### What Needs to Change from V1
1. **Header clutter & wrapping:** Operational metadata (`Healthy`, `0.1.0 · production`, manual refresh button, and `0/14` badge) wraps onto a second row below the navigation bar, breaking visual rhythm and making the app feel like an ops console.
2. **Engineering copy exposed to the user:** The `Today` subtitle (*"Progress and streaks are derived live from your immutable Session/Log history."*) exposes backend implementation details instead of concise user status.
3. **Uniform white-card stack ("boxes inside boxes"):** Three nearly identical white cards (`Today`, `Workout`, `Achievements`) float vertically in excessive cool-gray whitespace with no clear visual anchor. Inside `Today`, three nested KPI boxes (`SCHEDULED DONE: 0 / 0`, `ACTIVE HABITS: 1`, `RECENT LOGS: 0`) consume prime space without displaying actionable habits.
4. **Zero-state telemetry without immediate action:** Showing `0 / 0`, `0`, `0d streak`, `Best 0d`, `Today: 0 / 15 min`, `0 sessions logged`, and `0 of 14 unlocked` makes the screen feel passive. The user cannot check in a habit directly from `Today`.
5. **Underutilized `Workout`, `Reading`, and `Achievements`:**
   - `Workout` hides `0 / 15 min` inside a small neutral pill with no visual progress bar or routine summary.
   - `Reading` has a top-level tab but no daily visibility on `Today`.
   - `Achievements` is reduced to a single line of text (`0 of 14 unlocked`) and a button, offering no visual badge showcase.

---

## 3. V2 Design Philosophy & Non-Negotiable Rules

### Core Principles
- **Action-first workspace:** Place daily habit check-ins and the primary logging CTA immediately in view—no marketing heroes, decorative banners, or passive overview fluff.
- **Hairline structure over shadows:** Separate regions with `1px` structural borders and deliberate tonal surface steps (`#111114` → `#16161A` → `#1A1A20` → `#23232C`), never heavy drop shadows or nested cards-inside-cards.
- **Strict 90/10 color discipline:** 90% neutral dark graphite surfaces and typography; 10% single tactical crimson accent strictly for primary CTAs, active nav indicator, progress fills, and unlocked highlights.
- **Zero gaming terminology:** Adopt the *visual structure and precision* of a desktop game client (Steam), **never** RPG/gamification copy.

### Explicitly Banned (Agentic Guardrails)
- **BANNED copy:** Gaming/RPG terms (`XP`, `Level`, `Quests`, `Contracts`, `STR/WIS`, `Combo`, `Buff`, `Boss`), backend/database jargon (`immutable Session/Log history`), buzzwords, exclamation marks in empty states.
- **BANNED visuals:** Purple/indigo gradients, neon/acid glows, frosted-glass blur walls (`backdrop-filter: blur`), gradient buttons, rainbow status badges, heavy drop shadows, decorative emojis in navigation/headers/badges.
- **BANNED placeholders:** Fake names (`John Doe`, `Acme Corp`) or synthetic motivational quotes.

---

## 4. Design System Tokens — Crimson & Graphite

All styles must be implemented via semantic CSS variables (or mapped Tailwind theme tokens) with no hardcoded ad-hoc colors in components.

### Color Tokens

| Token | Hex | Role |
|---|---|---|
| `--surface-chrome` | `#111114` | Top client header bar (`48px`) and bottom status bar (`32px`) |
| `--surface-sidebar` | `#16161A` | Left Library-style habits rail |
| `--surface-canvas` | `#1A1A20` | Primary workspace canvas |
| `--surface-actionbar` | `#202028` | Top action & metrics strip inside workspace |
| `--surface-panel` | `#23232C` | Content module panels (`Today’s Habits`, `Workout`, `Reading`, `Achievements`) |
| `--surface-panel-hover` | `#2B2B36` | Interactive row hover state |
| `--surface-selected` | `#2E2933` | Active/selected habit row & active filter pill |
| `--surface-well` | `#121217` | Inset inputs, progress bar tracks, locked badge wells, subtle tags |
| `--border-subtle` | `#31313D` | Standard `1px` hairline divider and panel border |
| `--border-strong` | `#444454` | Secondary button hover borders and unchecked checkbox outlines |
| `--text-primary` | `#F1F1F5` | Primary headings, active habit titles, key numeric values |
| `--text-secondary` | `#C4C4D0` | Section headers, secondary labels, activity feed items |
| `--text-muted` | `#8A8A9C` | Metadata, timestamps, uppercase metric captions, inactive tabs |
| `--accent` | `#DF4B5B` | Active tab bottom border (`2px`), progress bar fill, focus-visible ring, completion dot |
| `--accent-soft` | `#F06B79` | Streak figures, active tab text, subtle icon accents, links |
| `--cta-bg` | `#C93B4B` | Primary action button background & checked checkbox fill |
| `--cta-hover` | `#DC4859` | Primary CTA hover |
| `--cta-active` | `#B0313F` | Primary CTA active press |
| `--cta-border` | `#E65C6B` | Primary CTA crisp `1px` border |
| `--cta-fg` | `#FFF5F6` | Primary CTA label text |
| `--badge-unlocked-bg` | `#311F24` | Unlocked square achievement tile fill |
| `--badge-unlocked-border` | `#78333E` | Unlocked square achievement tile border |
| `--skeleton` | `#292934` | Loading skeleton block fill |

### Typography, Geometry & Motion
- **Spacing scale:** Strict `4px / 8px` grid (`16px–20px` internal panel padding, `20px` grid gutters).
- **Border radius:** Crisp desktop-client geometry (`rounded-sm` / `2px–4px` on panels, buttons, inputs, progress tracks, and achievement tiles).
- **Typography:**
  - Clean sans-serif UI body (`13px–14px`), minimum readable text `12px` (`11px` allowed only for uppercase tracked micro-labels above metrics).
  - Uppercase tracked section headings (`text-xs font-semibold uppercase tracking-wider`).
  - `font-mono tabular-nums` mandatory on all dates, fractions (`1 / 4`), durations (`10 / 15 min`), streaks (`4d`), page counts (`12 / 20 pp`), and timestamps (`07:40`).
- **Icons:** Monochrome `16px` stroke icons (Lucide). Never emojis.
- **Transitions:** Fast and functional (`150ms ease`) on `background-color`, `border-color`, `color`, and `opacity`.

---

## 5. V1 → V2 Structural & Component Specification

### 5.1 Top Client Chrome (`48px`, `#111114`)
- **Left:** App brand mark/wordmark (`HABITS`) + single-row horizontal nav tabs (`TODAY`, `ROUTINES`, `READING`, `HABITS`, `HISTORY`) in uppercase tracked typography.
- **Active tab state:** `--accent-soft` text + `2px` bottom border in `--accent` (`#DF4B5B`), `aria-current="page"`.
- **Right:** Current date (`YYYY-MM-DD`, tabular) and compact achievements counter chip (`X / 14`).
- **Removed from header:** `Healthy`, `0.1.0 · production`, and manual refresh button (moved to bottom status bar; syncing occurs automatically).

### 5.2 Left Library Sidebar (`240px–260px` on `md+`, `#16161A`)
- **Header:** `ACTIVE HABITS` + live completion ratio (`done/total`).
- **Filter input:** Compact search box (`Filter by name`) using `--surface-well` background and `1px` `--border-subtle`.
- **Habit list:** Dense, scannable rows showing an `8px` completion indicator (solid `--accent` dot when done, muted ring when remaining), truncated habit name, and right-aligned streak (`Xd`). Clicking selects/focuses the habit in the main view.
- **Footer CTA:** Full-width secondary button (`+ Add habit`).

### 5.3 Workspace Action & Metrics Strip (`#202028`, `border-b`)
Modeled after Steam’s high-utility detail action bar:
- **Primary CTA button (`--cta-bg`, `40px` height):** Context-aware primary action (`Check in next` when habits remain, `Log workout` when daily habits are done, `Add first habit` in empty state).
- **Compact tabular telemetry row:**
  - `SCHEDULED` → `X / Y done`
  - `WORKOUT` → `X / 15 min`
  - `LOGS TODAY` → `N`
- **Right-aligned Achievements progress meter:** `ACHIEVEMENTS` + `X / 14` over a slim `6px` progress bar (`--surface-well` track, `--accent` fill).

### 5.4 Main 2-Column Content Stage (`lg:grid-cols-12`, `7 / 5` split)

#### Left Column (`7 cols`)
1. **`Today’s Habits` Panel (`--surface-panel`, `1px` border)**
   - Header: `TODAY’S HABITS` + segmented filter (`All` | `Remaining` | `Done`).
   - Rows (`divide-y`): Custom accessible checkbox (`role="checkbox"`, `aria-checked`, `--cta-bg` fill when checked), habit title (strikethrough + muted when done), metadata line (`Routine · Target · Last logged`), and right-aligned streak (`Xd` in `--accent-soft`).
2. **`Recent Activity` Panel**
   - Header: `RECENT ACTIVITY` + entry count.
   - Compact chronological rows: monospace timestamp (`HH:MM`), entry description, and neutral category tag (`Habit`, `Workout`, `Reading`).

#### Right Column (`5 cols`)
1. **`Workout` Module**
   - Header: Dumbbell icon + `WORKOUT` + state pill (`Kettlebell` or `Rest day`).
   - Body: Concise routine summary (e.g., `16 kg Swings (10x10) and Turkish Get-Ups. Daily target: 15 min.`) or calm rest-day note.
   - Progress: `Today` · `X / 15 min` + `8px` horizontal progress bar (`--accent` fill).
   - Footer metadata: `Xd streak · Best Yd` and `N logged`, followed by full-width secondary CTA (`+ Log session`).
2. **`Reading` Module**
   - Header: Book icon + `READING` + `X / Y pp` tabular count.
   - Active book/chapter subtitle + `8px` progress bar + quick-log secondary button (`Log pages`).
3. **`Achievements` Showcase**
   - Header: `ACHIEVEMENTS` + `X of 14`.
   - **6-column square badge grid:** Monochrome `16px` icon inside `aspect-square` tiles.
     - Locked: `--surface-well` fill, `--border-subtle`, `45%` opacity.
     - Unlocked: `--badge-unlocked-bg` (`#311F24`), `--badge-unlocked-border` (`#78333E`), `--accent-soft` icon.
     - Tooltip (`title` / accessible popover) showing badge title and unlock condition.
   - Footer: `View all` link routing to the full achievements view.

### 5.5 Bottom Status Bar (`32px`, `#111114`)
- **Left:** Status indicator dot (`--accent` or muted green) + `Healthy · 0.1.0 · production`.
- **Right:** Sync state (`Synced`).

---

## 6. Required States & Accessibility

| State | Expected Behavior |
|---|---|
| **Hover** | Rows shift from `--surface-panel` to `--surface-panel-hover` (`150ms ease`); secondary buttons brighten border to `--border-strong`. |
| **Focus Visible** | All interactive elements show `outline: 2px solid #DF4B5B; outline-offset: 2px` on keyboard focus. |
| **Loading** | Render structural pulse skeletons (`--skeleton: #292934`) matching the exact layout of the sidebar, action bar, habit rows, and side modules with `aria-busy="true"`. |
| **Empty (`Today`)** | Display `"No habits scheduled for today"`, concise 1-line helper text, and a single primary CTA (`Add first habit`). No exclamation marks or illustrations. |
| **Filtered Empty** | Display `"No habits match this filter"` inside the list container without collapsing the panel header. |
| **Responsive (`< 768px`)** | Top nav tabs scroll horizontally without wrapping; left sidebar stacks above or collapses behind a filter toggle; main 2-column stage collapses to 1 column with `16px` padding. |

---

## 7. Spec-Driven Acceptance Criteria

An implementation satisfies V2 when all of the following are verified:

- [ ] **Header cleanliness:** Navigation stays on a single `48px` row; `Healthy` and version string appear only in the `32px` bottom status bar.
- [ ] **Copy hygiene:** Zero occurrences of `"immutable Session/Log history"`, zero RPG/gaming terms, zero decorative emojis, and zero exclamation marks in empty states.
- [ ] **Palette fidelity:** All surfaces, borders, text, and accents strictly match the **Crimson & Graphite** token table (no leftover Tailwind default slate/blue/indigo values, no gradients, no blurs, no glow shadows).
- [ ] **Direct utility on `Today`:** Users can filter, select, and toggle habit completion, log a kettlebell workout, and log reading progress directly from `Today` without extra navigation hops.
- [ ] **Visual progress & badges:** `Workout`, `Reading`, and `Achievements` each display linear progress meters with `tabular-nums`, and `Achievements` displays the square icon tile grid reflecting live unlock states.
- [ ] **Complete states:** `Populated`, `Loading` (skeletons), and `Empty` states are implemented and keyboard-accessible (`Tab`, `Space`/`Enter`, visible `#DF4B5B` focus rings).

---

## 8. V2 Target Layout Wireframe (Desktop)

```text
+---------------------------------------------------------------------------------+
| HABITS   [TODAY]  ROUTINES  READING  HABITS  HISTORY        2026-12-27  [3/14] |  48px (#111114)
+--------------------+------------------------------------------------------------+
| ACTIVE HABITS 1/4  | [ Check in next ]  SCHEDULED 1/4  WORKOUT 10/15m  LOGS 3   |  Action Bar (#202028)
| [ Filter by name ] |                                  ACHIEVEMENTS 3/14 [===--] |
+--------------------+-------------------------------------+----------------------+
| * Morning walk  9d | TODAY'S HABITS  [All|Remaining|Done]| WORKOUT   [Kettlebell]
| o Deep work     6d |-------------------------------------| 16 kg Swings 10x10   |
| o No caffeine  14d | [x] Morning water & walk         9d | Today     10/15 min  |
| o Evening plan  4d | [ ] Focused deep work block      6d | [========----]       |
|                    | [ ] No caffeine after 14:00     14d | 4d streak · Best 12d |
|                    | [ ] Evening review & 3 tasks     4d | [ + Log 5 min ]      |
|                    +-------------------------------------+----------------------+
|                    | RECENT ACTIVITY           3 entries | READING     12/20 pp |
|                    |-------------------------------------| Book · Ch. 5         |
|                    | 07:40  Morning water & walk [Habit] | [=======-----]       |
|                    | 12:15  Kettlebell 10 min  [Workout] | [ Log 5 pages ]      |
|                    | 18:05  Reading 12 pages   [Reading] +----------------------+
|                    |                                     | ACHIEVEMENTS 3 of 14 |
|                    |                                     | [X][X][X][ ][ ][ ]   |
|                    |                                     |             View all |
| [ + Add habit ]    |                                     |                      |
+--------------------+-------------------------------------+----------------------+
| * Healthy · 0.1.0 · production                                          Synced |  32px (#111114)
+---------------------------------------------------------------------------------+
```
