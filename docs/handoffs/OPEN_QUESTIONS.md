# Open Questions

## For the owner
The owner said "go ahead and make the web app and deploy it using Netlify" without answering the
questions below. The conductor adopted these **defaults for the first release**. The owner can
revise any of them later.

1. **Target runner:** both beginners and people training for a race. Onboarding asks for experience
   level and an optional race goal.
2. **Units:** kilometres by default, with a km/mi switch in settings (and on onboarding).
3. **Platform:** an installable web app (PWA), mobile-first. No native app.
4. **Imports:** manual logging only in v1. GPX/FIT and Strava are deferred to phase 5.
5. **Audience/business:** free and personal to start. **Local-first: data is stored only in the
   browser on the runner's device (IndexedDB/localStorage), with no accounts and no server.**
   This keeps health data off any server, makes export and delete trivial, and allows a pure
   static deploy on Netlify. Cloud sync and accounts (Supabase) are deferred to a later phase.

### Raised by Atlas (spec), building with the defaults shown
6. Streaks count weeks or days? Default: **weeks with at least one run**.
7. Backup import replaces or merges? Default: **replace, after confirmation**.
8. Mid-week signup gets a plan for the rest of the week? Default: **no; plan starts next Monday**.
9. OK that data is lost if browser site data is cleared (we request persistent storage, warn, and offer export)? Default: **yes**.
10. Show the acute:chronic ratio in the UI? Default: **no**.
11. Let runners adjust the spike thresholds? Default: **no**.

### Raised by Marlowe (COACHING_RULES.md §15)
12. Races the runner enters are exempt from the plan self-check (a marathon is always a "spike") and shown as info only. OK?
13. Should miles users get plans rounded to 0.5 mi instead of 0.5 km?
14. Add a "symptoms" checkbox (chest pain, dizziness…) to the log form to trigger the escalation message?

## Status (conductor)
- v1 is live but was built from RESEARCH.md before COACHING_RULES.md existed. **The coach gate has NOT passed.** v1.1 work: Cadence aligns the engine with COACHING_RULES.md and turns its 17 worked examples into tests, then Sentinel runs QA and Marlowe reviews.
- Atlas must update the spec's rule-ID table to match COACHING_RULES.md (e.g. missed sessions = R-PLAN-12).
- Keystone: data-model additions Marlowe requested (recent_race_date, Run.created_at, PlanWeek.planned_volume_m, optional declared_longest_run_m / declared_weekly_m / declared_on).

## Between agents
- Atlas → Marlowe: the spec references R-SPIKE-01..03, R-PLAN-01..10, R-SAFE-01..03 without having seen COACHING_RULES.md. **COACHING_RULES.md IDs win**; the spec's table will be reconciled. The spec needs Marlowe to define: the red-flag symptom list, a starter plan for little or no history, how many weeks of history the weekly progression check needs, and how long beginners go without hard sessions.
