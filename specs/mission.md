# Project Mission

> Seeded from [VISION.md](./vision0.1/VISION.md), refined for `v0.2.0` with [v01feedback.md](./vision0.2/v01feedback.md), and grounded in confirmed project scope decisions. All specifications, architecture decisions, and implementation work must align with the goals, boundaries, and domain terminology defined here.

## 1. Mission & Problem Statement

### Mission

Build a personal habit-building system that drives long-term consistency by combining guided daily execution with meaningful, milestone-driven gamification.

### The Problem

Generic habit trackers fail to sustain long-term behavior change for two structural reasons:

- **Passive Checkboxes**: Most trackers reduce complex activities (such as strength training or reading a book) to a binary "Done / Not Done" toggle. They provide no structured guidance during execution and capture no meaningful domain progress (e.g., total volume lifted, pages read, or progressive overload).
- **Shallow Gamification**: Standard trackers rely almost exclusively on fragile daily streaks. When a streak breaks, motivation collapses because there is no permanent record of cumulative mastery or tiered milestones to work toward.

### The Solution

A single-user, extensible habit platform that treats execution as a first-class workflow—starting with **Kettlebell Routines** and **Book Reading**—paired with a Steam-like **Achievement Engine** that permanently rewards consistency, volume, and domain-specific feats.

## 2. Target User & Usage Context

- **Primary Persona**: A single, self-directed individual (personal-first experience) who wants structured execution for physical training and intellectual habits, and who is motivated by measurable progression and permanent achievement unlocks.
- **Usage Context**: Accessed as a focused desktop-client-style workspace on larger screens for daily habit check-ins, planning, and progress review, and on a responsive mobile browser (`< 768px`) during active workouts or reading sessions.

## 3. Core Engagement Loop

Every feature in the application must reinforce this four-stage daily loop:

1. **Plan / Trigger**: Open the action-first `Today` workspace to see active habits ready for direct check-in, daily workout and reading progress, recent activity, and achievement progress.
2. **Execute or Log**:
   - **Active Execution**: Launch a custom or duration-based pre-made daily Kettlebell routine with guided exercise form animations and log sets, reps, and weights in real time.
   - **Progress Logging**: Check in daily habits directly from `Today` or record incremental progress (e.g., pages or chapters read in an active book).
3. **Earn & Unlock**: Upon completing a session or log, the core engine recalculates streaks, updates cumulative metrics, and evaluates achievement criteria—triggering immediate feedback when milestones are unlocked.
4. **Review**: Inspect history, active streaks, completed books, workout volume trends, and unlocked/locked achievements to decide the next target.

## 4. Core Pillars (`v0.1.0` Baseline & `v0.2.0` Enhancements)

### Pillar 1: Structured Routines (Initial Domain: Kettlebell Training)

- **Guided Execution & Form Animations (`v0.2.0`)**: Step-by-step workout execution rather than a static checklist, paired with guided visual form animations showing how curated Kettlebell exercises should look during execution (for both pre-made generated daily workouts and matching exercises in custom routines), with reduced-motion fallback.
- **Duration-Based Pre-Made Daily Routines (`v0.2.0`)**: Deterministic, backend-driven generation of a pre-made daily Kettlebell workout based on the user's input duration in minutes—complementing manual custom routine templates with zero AI/LLM dependency.
- **Workout Structure**: Reusable routine templates composed of exercises, target sets, target reps, and load (weight).
- **Session Logging**: Record actual performance (completed sets, reps, weight used) with configurable weight units (`kg` / `lb`) and mark a session complete.
- **Progression Visibility**: Surface previous session performance so the user can apply progressive overload.

### Pillar 2: Habit & Reading Tracker (Extensible Core)

- **Reading Domain (v1)**: Manage a personal library of books (e.g., Currently Reading, Completed, Queue), log reading sessions by pages or chapters, track book completion, and maintain reading streaks.
- **Extensible Habit Engine**: Model habits generically enough that future domains (e.g., meditation, language learning, hydration, sleep) can be added as new habit types or configurations without rewriting the core tracking, streak, or achievement engines.

### Pillar 3: Achievement & Milestone Engine

- **Steam-Like Unlock System**: A catalog of defined achievements with clear unlock criteria, states (`Locked`, `In Progress`, `Unlocked`), and persisted unlock timestamps.
- **Multi-Dimensional Triggers**: Support evaluation across:
  - **Consistency / Streaks** (e.g., 7-day, 30-day, 100-day streaks).
  - **Cumulative Volume** (e.g., total kettlebell volume lifted across configured units; 1,000 pages read).
  - **Discrete Milestones** (e.g., first workout completed, first book finished, completing a specific routine program).
- **Deterministic Evaluation**: Achievement unlocks are computed automatically from recorded `Session/Log` data—never manually checked off by the user.

## 5. Product Principles & Constraints

- **Action-First Desktop-Client Workspace (`v0.2.0` — Crimson & Graphite)**: Deliver a structured, high-craft workspace across all views (`Today`, `Routines`, `Reading`, `Habits`, `History`, and `Achievements`) inspired by Steam's Library & Detail spatial discipline in a calm dark **Crimson & Graphite** palette (90% neutral dark graphite surfaces, 10% muted tactical crimson accent, `1px` hairline structural borders, no nested cards-inside-cards, single-row `48px` top chrome, and a `32px` bottom status bar for operational metadata). Place direct habit check-ins, `Recent Activity`, `Workout`, `Reading`, and the `Achievements` badge showcase immediately in view on `Today`.
- **Web-First, Responsive Mobile Usability**: Preserve touch-friendly, one-handed mobile ergonomics on `< 768px` viewports (horizontally scrollable nav tabs, collapsible/stacked sidebar, single-column stage) alongside the desktop workspace. PWA installability and offline syncing remain out of scope through `v0.2.0`.
- **User-Facing Copy & Visual Hygiene (`v0.2.0`)**: Preserve 100% standard habit-tracking language in end-user UI copy. Explicitly ban backend/engineering jargon (e.g., `"immutable Session/Log history"`), RPG/gaming terminology (`XP`, `Level`, `Quests`, `Contracts`, `STR/WIS`, `Combo`, `Buff`, `Boss`), decorative emojis in navigation/headers/badges, fake placeholders, synthetic motivational quotes, exclamation marks in empty states, gradients, frosted-glass blurs, neon glows, and heavy drop shadows.
- **API-First Architectural Decoupling**: Core domain logic—including deterministic daily Kettlebell routine generation, `Today` summary/daily-target aggregation, state transitions, streak calculations, and achievement evaluation—must be strictly decoupled from the web presentation layer behind a clean API boundary. The web UI is the first client; business rules must never live exclusively in UI components so that a dedicated mobile app can be built cleanly in the future.
- **Single-User Boundary (Future-Auth Ready)**: No authentication, sign-in, or sign-up flows are built in `v0.1.0`–`v0.2.0`, but the architecture and data boundaries should stay cleanly structured so authentication can be added in the future without major rewrites.
- **Immutable Source of Truth**: `Session/Log` records are immutable, timestamped entries that serve as the single source of truth for all derived metrics, streaks, and achievements.
- **Configurable Weight Units**: Workout logging and cumulative volume calculations must support both `kg` and `lb`.

## 6. Explicit Non-Goals (`v0.1.0` – `v0.2.0`)

To prevent scope creep, the following remain explicitly out of scope through `v0.2.0`:

- **Authentication & Accounts**: No authentication, sign-in, sign-up, user management, or multi-tenant/SaaS infrastructure (billing, subscriptions, organizations)—while keeping future auth extensibility in mind.
- **Social & Multiplayer Features**: No user profiles, friend lists, social feeds, sharing cards, or leaderboards.
- **Hardware & Wearable Integrations**: No Apple Health, Google Fit, Garmin, Strava, or Bluetooth heart-rate monitor syncing.
- **AI-Generated Coaching**: No LLM-generated workout plans, chatbots, or automated form analysis (pre-made daily Kettlebell routine generation in `v0.2.0` is strictly deterministic and rule-based on the backend).
- **Native Mobile Binaries & PWA/Offline Support**: No iOS/Android native apps, PWA installability, or offline synchronization (a dedicated mobile client may be developed after `v0.2.0`).
- **Mandatory External Book/Media APIs**: No mandatory dependency on third-party book databases, media/animation CDNs, or barcode scanners; manual book entry and self-hosted exercise animations must work seamlessly.

## 7. Success Criteria

### `v0.1.0` Launch Baseline

The `v0.1.0` MVP baseline satisfies all of the following observable outcomes:

1. **End-to-End Kettlebell Workflow**: The user can define a structured kettlebell routine, execute a full workout session on a mobile browser, log actual sets/reps/weights (in `kg` or `lb`), and view the completed session in history.
2. **End-to-End Reading Workflow**: The user can add a book manually, log daily reading progress (pages or chapters), mark the book as completed, and see accurate reading streak updates.
3. **Automated Achievement Unlocks**: Completing workouts and reading logs automatically evaluates and unlocks at least three distinct categories of achievements (streak-based, volume-based, and milestone-based) with persisted timestamps.
4. **Domain Extensibility**: A new, simple habit type can be tracked using the core habit engine without modifying the achievement or streak calculation architecture.
5. **Client-Server Decoupling**: All core operations (logging sessions, querying history, evaluating achievements) are exposed through a clean API contract independent of the web frontend.

### `v0.2.0` Release Criteria

The `v0.2.0` release (Guided Kettlebell Workouts & Crimson & Graphite UI Redesign) is successful when all `v0.1.0` criteria remain intact and all of the following observable outcomes are met:

1. **Duration-Based Daily Kettlebell Generation**: The user can input a desired workout duration in minutes and receive a deterministic, pre-made daily Kettlebell routine from the backend API ready to execute and log end-to-end.
2. **Guided Exercise Form Animations**: Curated Kettlebell exercises (across both generated daily workouts and matching exercises in custom routines) display clear, guided movement animations during execution on desktop and mobile browsers, with a reduced-motion fallback.
3. **Crimson & Graphite Visual & Copy Fidelity**: All views (`Today`, `Routines`, `Reading`, `Habits`, `History`, and `Achievements`) conform to the Crimson & Graphite token palette, single-row `48px` header, `32px` bottom status bar, zero banned backend/RPG copy or decorative emojis, and no gradients/blurs/glows.
4. **Action-First `Today` & Accessible Complete States**: Users can filter, select, and check in habits, track/log workouts and reading progress with linear `tabular-nums` meters, and inspect the live `Achievements` icon showcase directly from `Today`, with complete `Populated`, `Loading` (skeletons), `Empty`, and `Filtered Empty` states and keyboard accessibility (`#DF4B5B` focus rings).

## 8. Canonical Domain Glossary

All specifications, data models, API contracts, and code must use these exact terms (while user-facing UI copy translates technical concepts into plain habit-tracking language under the Copy & Visual Hygiene principle above):

- **Habit**: A recurring behavior or goal tracked over time (e.g., "Daily Reading", "Kettlebell Training"). A Habit defines the tracking rules, target frequency, and domain category.
- **Routine**: A structured, reusable template of ordered steps or exercises executed as a single unit (e.g., "Simple & Sinister Kettlebell Workout"). A Routine belongs to a Habit or domain and defines what to do.
- **Session/Log**: An immutable, timestamped record of an actual execution or progress entry (e.g., a completed kettlebell workout with recorded sets/reps/weight, or a reading log of 25 pages). `Session/Log` entries are the single source of truth for all metrics, streaks, and achievements.
- **Streak**: A derived metric representing the count of consecutive qualifying periods (e.g., days or scheduled intervals) in which a Habit met its completion criteria, calculated directly from `Session/Log` records.
- **Achievement**: A permanent, system-evaluated badge or milestone unlocked when a user's `Session/Log` history satisfies a predefined rule (e.g., cumulative volume, streak length, or discrete completion count).
