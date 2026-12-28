# Project Mission

> Seeded from [VISION.md](./vision0.1/VISION.md) and confirmed project scope decisions. All specifications, architecture decisions, and implementation work must align with the goals, boundaries, and domain terminology defined here.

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

- **Primary Persona (v1)**: A single, self-directed individual (personal-first experience) who wants structured execution for physical training and intellectual habits, and who is motivated by measurable progression and permanent achievement unlocks.
- **Usage Context**: Primarily accessed on a mobile browser during active workouts or reading sessions, and on desktop or mobile for planning and reviewing progress.

## 3. Core Engagement Loop

Every feature in the application must reinforce this four-stage daily loop:

1. **Plan / Trigger**: Open the dashboard to see today's scheduled routines, active books, and pending habits.
2. **Execute or Log**:
   - **Active Execution**: Launch a structured routine (e.g., a kettlebell workout) and log sets, reps, and weights in real time.
   - **Progress Logging**: Record incremental progress on a habit (e.g., pages or chapters read in an active book).
3. **Earn & Unlock**: Upon completing a session or log, the core engine recalculates streaks, updates cumulative metrics, and evaluates achievement criteria—triggering immediate feedback when milestones are unlocked.
4. **Review**: Inspect history, active streaks, completed books, workout volume trends, and unlocked/locked achievements to decide the next target.

## 4. Core Pillars (v1 / MVP)

### Pillar 1: Structured Routines (Initial Domain: Kettlebell Training)

- **Guided Execution**: Step-by-step workout execution rather than a static checklist.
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

- **Web-First, Mobile-Friendly (v1)**: Delivered as a responsive web application optimized for touchscreens (usable one-handed during a kettlebell workout) while remaining clean on desktop screens. PWA installability and offline syncing are not required in v1.
- **API-First Architectural Decoupling**: Core domain logic, state transitions, streak calculations, and achievement evaluation must be strictly decoupled from the web presentation layer behind a clean API boundary. The web UI is the first client; business rules must never live exclusively in UI components so that a dedicated mobile app can be built cleanly after v1 is complete.
- **Single-User Boundary (Future-Auth Ready)**: No authentication, sign-in, or sign-up flows are built in v1, but the architecture and data boundaries should be designed cleanly so authentication can be added in the future without major rewrites.
- **Immutable Source of Truth**: `Session/Log` records are immutable, timestamped entries that serve as the single source of truth for all derived metrics, streaks, and achievements.
- **Configurable Weight Units**: Workout logging and cumulative volume calculations must support both `kg` and `lb`.

## 6. Explicit Non-Goals (v1)

To prevent scope creep, the following are explicitly out of scope for v1:

- **Authentication & Accounts**: No authentication, sign-in, sign-up, user management, or multi-tenant/SaaS infrastructure (billing, subscriptions, organizations) in v1—while keeping future auth extensibility in mind.
- **Social & Multiplayer Features**: No user profiles, friend lists, social feeds, sharing cards, or leaderboards.
- **Hardware & Wearable Integrations**: No Apple Health, Google Fit, Garmin, Strava, or Bluetooth heart-rate monitor syncing.
- **AI-Generated Coaching**: No LLM-generated workout plans, chatbots, or automated form analysis.
- **Native Mobile Binaries & PWA/Offline Support**: No iOS/Android native apps, PWA installability, or offline synchronization in v1 (a dedicated mobile client may be developed after v1 is complete).
- **Mandatory External Book/Media APIs**: No mandatory dependency on third-party book databases or barcode scanners for v1; manual book entry must work seamlessly.

## 7. Success Criteria (v1 Launch)

The v1 release is successful when all of the following observable outcomes are met:

1. **End-to-End Kettlebell Workflow**: The user can define a structured kettlebell routine, execute a full workout session on a mobile browser, log actual sets/reps/weights (in `kg` or `lb`), and view the completed session in history.
2. **End-to-End Reading Workflow**: The user can add a book manually, log daily reading progress (pages or chapters), mark the book as completed, and see accurate reading streak updates.
3. **Automated Achievement Unlocks**: Completing workouts and reading logs automatically evaluates and unlocks at least three distinct categories of achievements (streak-based, volume-based, and milestone-based) with persisted timestamps.
4. **Domain Extensibility**: A new, simple habit type can be tracked using the core habit engine without modifying the achievement or streak calculation architecture.
5. **Client-Server Decoupling**: All core operations (logging sessions, querying history, evaluating achievements) are exposed through a clean API contract independent of the web frontend.

## 8. Canonical Domain Glossary

All specifications, data models, API contracts, and code must use these exact terms:

- **Habit**: A recurring behavior or goal tracked over time (e.g., "Daily Reading", "Kettlebell Training"). A Habit defines the tracking rules, target frequency, and domain category.
- **Routine**: A structured, reusable template of ordered steps or exercises executed as a single unit (e.g., "Simple & Sinister Kettlebell Workout"). A Routine belongs to a Habit or domain and defines what to do.
- **Session/Log**: An immutable, timestamped record of an actual execution or progress entry (e.g., a completed kettlebell workout with recorded sets/reps/weight, or a reading log of 25 pages). `Session/Log` entries are the single source of truth for all metrics, streaks, and achievements.
- **Streak**: A derived metric representing the count of consecutive qualifying periods (e.g., days or scheduled intervals) in which a Habit met its completion criteria, calculated directly from `Session/Log` records.
- **Achievement**: A permanent, system-evaluated badge or milestone unlocked when a user's `Session/Log` history satisfies a predefined rule (e.g., cumulative volume, streak length, or discrete completion count).
