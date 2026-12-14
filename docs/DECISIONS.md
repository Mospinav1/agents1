# Decision Log

Format: `[Agent] YYYY-MM-DD: decision. Reason.`

[Conductor] 2026-12-14: Team of 7 subagents, coordinated by the main session through handoff files. Reason: subagents cannot call each other directly; files give one shared, reviewable memory.
[Conductor] 2026-12-14: Primary spike rule = single run longer than 110% of the longest run in the previous 30 days. Reason: Frandsen et al. BJSM 2025; weekly 10% rule poorly supported.
[Conductor] 2026-12-14: Default stack = Next.js PWA + pure TypeScript engine + Supabase. Reason: one codebase, fast MVP, built-in auth and row-level security. Open to change in Phase 1.
[Conductor] 2026-12-14: Owner asked to build and deploy on Netlify. Adopted defaults for the open questions (see OPEN_QUESTIONS.md): both beginner and race runners; km with mi toggle; PWA; manual logging only; local-first storage in the browser, no accounts or backend in v1. Reason: ships fastest, keeps health data on the device, deploys as a static site. Supersedes the Supabase default for v1.
[Atlas] 2026-12-14: v1 MVP = F1–F7 plus X1 (installable offline PWA), 30 stories in PRODUCT_SPEC.md. F7 becomes local-first: data on device, JSON/CSV export, JSON import, delete all; no accounts. Reason: matches the owner defaults; one build cycle.
[Atlas] 2026-12-14: Out of scope for v1: accounts, cloud sync, GPX/FIT/Strava/health imports, notifications, AI explanations, coach view, social features, native app. Reason: none is needed for a runner to log, plan and get warned this week; imports and sync depend on later phases.
[Atlas] 2026-12-14: Streak counts weeks with at least one run, not days. Reason: daily streaks reward skipping rest days, which conflicts with the plan's rest-day rule. Owner may override.
[Atlas] 2026-12-14: Importing a backup replaces all data (after confirmation); no merge. Reason: merging needs duplicate detection, which is Relay's job in phase 5.
[Atlas] 2026-12-14: The plan covers only the next Monday–Sunday week; no plan for the rest of the current week. The plan is saved when first viewed and can be regenerated until its week starts, then becomes read-only. Reason: smallest workable version; the saved plan is needed to judge missed sessions (R-PLAN-09).
[Atlas] 2026-12-14: ACWR is left out of the v1 UI and spike thresholds are fixed (not runner-adjustable). Reason: ACWR is disputed and noisy for beginners; adjustable thresholds add settings and risk for little v1 value.
[Atlas] 2026-12-14: Spike warnings inform but never block saving a run; the pre-save warning appears live on the Log run form. Reason: logging must reflect what actually happened; the warning is for the decision, not the record.
[Atlas] 2026-12-14: No analytics or third-party scripts in v1, and no runner data in any network request. Reason: health data is a special category under GDPR; the local-first promise must be checkable in the network panel.
[Atlas] 2026-12-14: Safety stories F6.1–F6.3, F4.3 (the plan never self-flags) and F7.4 (delete all data) are fixed MVP scope and cannot be cut. Reason: safety is non-negotiable per the team rules.
[Atlas] 2026-12-14: The spec references coaching numbers only by the expected rule IDs (R-SPIKE-01..03, R-PLAN-01..10, R-SAFE-01..03). If they differ, COACHING_RULES.md wins and the spec table gets updated. Reason: Marlowe owns coaching numbers and is writing that file in parallel.
[Conductor] 2026-12-14: Owner asked to wrap up for an assignment deadline. Compressed phases 1–4: the conductor built v1 directly (Vite + React + TypeScript PWA, local-first storage) using the evidence-based rules in RESEARCH.md §2–3 instead of waiting for COACHING_RULES.md. Engine is pure and unit-tested (23 tests, including the R-SAFE self-check invariant). Keystone, Cadence, Juniper and Sentinel reviews are deferred to v1.1. Reason: deadline.
[Conductor] 2026-12-14: Chose Vite over Next.js. Reason: v1 has no server, so a static single-page app is simpler and deploys directly to Netlify.
