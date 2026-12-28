Product Vision (VISION.md)

Document Role: This document is the permanent North Star for all human contributors and AI agents. All specifications (SPEC.md), architecture decisions (ARCHITECTURE.md), and implementation tasks must align with the goals, terminology, and boundaries defined here.

1. Product Mission & Problem Statement

Mission

Build a personal habit-building system that drives long-term consistency by combining guided daily execution with meaningful, milestone-driven gamification.

The Problem

Generic habit trackers fail to sustain long-term behavior change for two structural reasons:

Passive Checkboxes: Most trackers reduce complex activities (like strength training or reading a book) to a binary "Done / Not Done" toggle. They provide no structured guidance during execution and capture no meaningful domain progress (e.g., total volume lifted, pages read, or progressive overload).

Shallow Gamification: Standard trackers rely almost exclusively on fragile daily streaks. When a streak breaks, motivation collapses because there is no permanent record of cumulative mastery or tiered milestones to work toward.

The Solution

A single-user, extensible habit platform that treats execution as a first-class workflow—starting with Kettlebell Routines and Book Reading—paired with a Steam-like Achievement Engine that permanently rewards consistency, volume, and domain-specific feats.

2. Target User & Core Loop

Target User

Primary Persona (v1): A single, self-directed individual (personal-first experience) who wants structured execution for physical training and intellectual habits, and who is motivated by measurable progression and permanent achievement unlocks.

Usage Context: Primarily accessed on a mobile browser during active workouts or reading sessions, and on desktop/mobile for planning and reviewing progress.

The Core Engagement Loop

Every feature in the application must reinforce this four-stage daily loop:

Plan / Trigger: The user opens the dashboard to see today's scheduled routines, active books, and pending habits.

Execute or Log:

Active Execution: The user launches a structured routine (e.g., a kettlebell workout) and logs sets, reps, and weights in real time.

Progress Logging: The user records incremental progress on a habit (e.g., pages or chapters read in an active book).

Earn & Unlock: Upon completing a session or log, the core engine recalculates streaks, updates cumulative metrics, and evaluates achievement criteria—triggering immediate feedback when milestones are unlocked.

Review: The user inspects their history, active streaks, completed books, workout volume trends, and unlocked/locked achievements to decide their next target.

3. Core Pillars & Capabilities (MVP)

Pillar 1: Structured Routines (Initial Domain: Kettlebell Training)

Guided Execution: Step-by-step workout execution rather than a static checklist.

Workout Structure: Support for reusable routine templates composed of exercises, target sets, target reps, and load (weight).

Session Logging: Ability to record actual performance (completed sets, reps, weight used) and mark a session complete.

Progression Visibility: Surface previous session performance so the user can apply progressive overload.

Pillar 2: Habit & Reading Tracker (Extensible Core)

Reading Domain (v1): Manage a personal library of books (e.g., Currently Reading, Completed, Queue), log reading sessions by pages or chapters, track book completion, and maintain reading streaks.

Extensible Habit Engine: Habits must be modeled generically enough that future domains (e.g., meditation, language learning, hydration, sleep) can be added as new habit types or configurations without rewriting the core tracking, streak, or achievement engines.

Pillar 3: Achievement & Milestone Engine

Steam-Like Unlock System: A catalog of defined achievements with clear unlock criteria, states (Locked, In Progress, Unlocked), and unlock timestamps.

Multi-Dimensional Triggers: Achievements must support evaluation across:

Consistency / Streaks (e.g., 7-day, 30-day, 100-day streaks).

Cumulative Volume (e.g., 10,000 kg total kettlebell volume lifted; 1,000 pages read).

Discrete Milestones (e.g., first workout completed, first book finished, completing a specific routine program).

Deterministic Evaluation: Achievement unlocks are computed automatically from recorded Session/Log data—never manually checked off by the user.

4. Platform & Evolution Strategy

Phase 1 (MVP): Web-First, Mobile-Friendly

Delivered as a responsive web application optimized for touchscreens (usable one-handed during a kettlebell workout) while remaining clean on desktop screens.

Designed with Progressive Web App (PWA) readiness in mind (installable to home screen, fast load times, mobile-native feel).

Future Phase: Native / Cross-Platform Mobile Client

The system may eventually expand to a dedicated mobile application.

Architectural Mandate: Core domain logic, state transitions, streak calculations, and achievement evaluation must be strictly decoupled from the web presentation layer via a clean, API-first boundary. The web UI is simply the first client consuming the domain API; business rules must never live exclusively in UI components.

5. Non-Goals / Out of Scope (v1)

To prevent scope creep during Agentic SDD, the following are explicitly out of scope for v1 and must not be designed or implemented:

Social & Multiplayer Features: No user profiles, friend lists, social feeds, sharing cards, or leaderboards.

Multi-Tenant / SaaS Infrastructure: No public sign-up flows, billing, subscriptions, or organization management (single-user / personal-first only).

Hardware & Wearable Integrations: No Apple Health, Google Fit, Garmin, Strava, or Bluetooth heart-rate monitor syncing.

AI-Generated Coaching: No LLM-generated workout plans, chatbots, or automated form analysis.

Native Mobile Binaries: No iOS (Swift) or Android (Kotlin) app store builds in Phase 1.

External Book/Media APIs (Optional/Deferred): No mandatory dependency on third-party book databases or barcode scanners for v1; manual book entry must work seamlessly.

6. Success Criteria (v1 Launch)

The v1 release is considered successful when all of the following observable outcomes are met:

End-to-End Kettlebell Workflow: The user can define a structured kettlebell routine, execute a full workout session on a mobile browser, log actual sets/reps/weights, and view the completed session in history.

End-to-End Reading Workflow: The user can add a book, log daily reading progress (pages/chapters), mark the book as completed, and see accurate reading streak updates.

Automated Achievement Unlocks: Completing workouts and reading logs automatically evaluates and unlocks at least three distinct categories of achievements (streak-based, volume-based, and milestone-based) with persisted timestamps.

Domain Extensibility: A new, simple habit type can be tracked using the core habit engine without modifying the achievement or streak calculation architecture.

Client-Server Decoupling: All core operations (logging sessions, querying history, evaluating achievements) are exposed through a clean API contract independent of the web frontend.

7. Glossary of Core Domain Terms

All future specifications (SPEC.md), data models, API contracts, and code must use these exact terms:

Habit: A recurring behavior or goal tracked over time (e.g., "Daily Reading", "Kettlebell Training"). A Habit defines the tracking rules, target frequency, and domain category.

Routine: A structured, reusable template of ordered steps or exercises executed as a single unit (e.g., "Simple & Sinister Kettlebell Workout"). A Routine belongs to a Habit or domain and defines what to do.

Session/Log: An immutable, timestamped record of an actual execution or progress entry (e.g., a completed kettlebell workout with recorded sets/reps/weight, or a reading log of 25 pages). Session/Log entries are the single source of truth for all metrics, streaks, and achievements.

Streak: A derived metric representing the count of consecutive qualifying periods (e.g., days or scheduled intervals) in which a Habit met its completion criteria, calculated directly from Session/Log records.

Achievement: A permanent, system-evaluated badge or milestone unlocked when a user's Session/Log history satisfies a predefined rule (e.g., cumulative volume, streak length, or discrete completion count).