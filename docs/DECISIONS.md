# Decision Log

Format: `[Agent] YYYY-MM-DD: decision. Reason.`

[Conductor] 2026-12-14: Team of 7 subagents, coordinated by the main session through handoff files. Reason: subagents cannot call each other directly; files give one shared, reviewable memory.
[Conductor] 2026-12-14: Primary spike rule = single run longer than 110% of the longest run in the previous 30 days. Reason: Frandsen et al. BJSM 2025; weekly 10% rule poorly supported.
[Conductor] 2026-12-14: Default stack = Next.js PWA + pure TypeScript engine + Supabase. Reason: one codebase, fast MVP, built-in auth and row-level security. Open to change in Phase 1.
[Conductor] 2026-12-14: Owner asked to build and deploy on Netlify. Adopted defaults for the open questions (see OPEN_QUESTIONS.md): both beginner and race runners; km with mi toggle; PWA; manual logging only; local-first storage in the browser, no accounts or backend in v1. Reason: ships fastest, keeps health data on the device, deploys as a static site. Supersedes the Supabase default for v1.
