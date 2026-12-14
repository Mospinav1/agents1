# Running Coach App: Research Brief

What the app does: **log your runs → suggest next week's training → flag sudden jumps in mileage.**

This brief covers what has to be built and the evidence each feature rests on. The agent team
(see `docs/TEAM.md`) uses it as its starting point.

---

## 1. Core features (MVP)

| # | Feature | What it means in practice |
|---|---------|---------------------------|
| F1 | **Run logging** | Manual entry: date, distance, duration, run type, effort (RPE 1–10), optional heart rate, notes, and a **pain/niggle flag** (location + severity 0–10). Pace is calculated, not typed. |
| F2 | **History & dashboard** | Weekly totals, a chart of the last 8–12 weeks, the longest run in the last 30 days, and current streaks. |
| F3 | **Spike detector** | Flags risky jumps in load, both *before* (on a planned run) and *after* (on a logged run). See §2. |
| F4 | **Next-week plan** | A suggested 7-day schedule (run type, distance or time, target pace or effort, rest days) built from recent history plus the runner's goal and availability. See §3. |
| F5 | **Runner profile** | Goal (general fitness, 5K, 10K, half, marathon, and a race date if there is one), days per week available, preferred long-run day, experience level, and a recent race time if known. |
| F6 | **Safety layer** | A disclaimer, a rule that pain overrides progression, and escalation text for red-flag symptoms. |
| F7 | **Accounts & data** | Sign-up and login, the runner's own data only, export (CSV/JSON), and account deletion. |

**Later phases:** GPX/FIT/TCX file import, Strava sync, Apple Health / Google Health Connect,
notifications, race-day taper plans, plain-English plan explanations written by an AI, and a coach view
for several athletes.

---

## 2. Detecting sudden mileage jumps

The rule many runners know is "don't add more than 10% a week," but the evidence for it is weak.
Newer research points at **single sessions**, not weekly totals. The detector should check
several signals and rank them:

| Signal | Rule | Evidence | Default severity |
|--------|------|----------|------------------|
| **Single-session spike** (primary) | A run's distance compared with the **longest run in the previous 30 days**. Above 110% raises a flag. | Frandsen et al., *BJSM* 2025 (5,205 runners, Garmin data): above 10% → hazard ratio 1.64; 30–100% → 1.52; above 100% → 2.28. In that study, week-to-week ratios and ACWR were **not** clearly linked to injury. | 110–130% = caution · 130–200% = warning · above 200% = high |
| **Weekly progression** | This week's distance compared with the average of the previous 3–4 weeks. | Nielsen et al., *JOSPT* 2014: novice runners who added more than about 30% over two weeks had more distance-related injuries. Buist et al. 2008: a strict 10%-per-week programme did **not** reduce injuries. | above 30% = warning (above 10% only as a soft note) |
| **Acute:chronic workload ratio (ACWR)** | 7-day load ÷ 28-day rolling average, using distance or session-RPE load (RPE × minutes, Foster). | Widely used but statistically disputed. Show it as information only. | Information only (above 1.5 displayed) |
| **Back after a break** | Gap of 14 days or more. The 30-day baseline has dropped, so return gradually. | Follows from the session-spike rule. | Changes how the plan is built |
| **Pain reported** | Pain flag of 4/10 or higher, or pain on two runs in a row. | Clinical common sense. | **Overrides everything:** no progression |

Design notes:
- The checks are **pure functions** of the run history. They are deterministic and covered by thorough unit tests.
- Every flag carries a reason a person can read ("Today's 16 km is 45% longer than your longest run in the last 30 days, 11 km").
- Thresholds live in one config file and cite their source, so the science agent can tune them.
- The plan generator calls the same checks on its own output, so **the app never suggests a run it would itself flag.**

---

## 3. Suggesting next week's training

A rules engine builds the plan. The numbers must never come from an LLM. If AI is used later, it only
*explains* the plan in words.

Inputs: the last 4–8 weeks of runs, the profile (goal, race date, days per week, long-run day), pain
flags, and the phase (base, build, peak, taper, recovery).

Rules to encode:
1. **Weekly volume target.** Start from the recent average, not from the single last week. Increase
   gently (about 5–10%) only if there was no pain and the last week was completed.
2. **Cutback week** every 3rd or 4th week: volume drops about 20–30%.
3. **Long run** is at most about 25–30% of the week (higher for marathon plans) and **at most 110% of the
   longest run in the last 30 days**, following the session-spike rule.
4. **Intensity split** of roughly 80% easy and 20% moderate or hard (Seiler's polarised training). Beginners get no hard sessions for
   the first 4–6 weeks.
5. **Hard days are never back to back.** There is at least one rest day each week.
6. **Pace targets** come from a recent race time, using Riegel's formula `T2 = T1 × (D2/D1)^1.06` or
   VDOT-style tables. Without a race time, targets fall back to effort (RPE) only.
7. **Taper** before a race: 2–3 weeks, cutting volume by 40–60% while keeping some intensity.
8. **Return-to-run** rules after a gap or pain: rebuild from a lower baseline.
9. **Adapt to what happened.** If last week's sessions were missed, do not "make up" mileage.

Output: 7 days, each with a type, a distance or duration, a target pace or RPE, a purpose ("aerobic
base"), and any flags.

---

## 4. Data model (first draft)

```
User(id, email, created_at)
RunnerProfile(user_id, goal_type, race_date?, race_distance?, days_per_week, long_run_day,
              experience_level, recent_race_distance?, recent_race_time?, units[km|mi])
Run(id, user_id, date, distance_m, duration_s, type[easy|long|tempo|interval|race|other],
    rpe?, avg_hr?, pain_score?, pain_location?, notes?, source[manual|gpx|strava])
PlanWeek(id, user_id, week_start, phase, target_volume_m, generated_at, engine_version)
PlannedSession(id, plan_week_id, date, type, distance_m?, duration_s?, target_pace?, target_rpe?, purpose)
Flag(id, user_id, run_id? | planned_session_id?, kind, severity, message, rule_version, created_at)
```

Store everything in **metres and seconds** and convert for display. Timezone handling matters,
because a week starts on Monday in the runner's local time.

---

## 5. Recommended tech stack (default; can change)

| Layer | Choice | Why |
|-------|--------|-----|
| App | **Next.js + TypeScript**, built as a **PWA** that installs on a phone | One codebase for web and mobile, and the quickest way to get the MVP into hands |
| Coaching engine | A **pure TypeScript module** (`/packages/engine`) | Can be tested alone and reused if a native app is built later |
| Database & auth | **Supabase** (Postgres, Auth, row-level security) | Managed, includes login, and row-level security keeps each runner's data private |
| Charts | Recharts | Simple and works with React |
| Tests | Vitest (engine and units), Playwright (end-to-end) | Fast; the engine needs a large set of test cases |
| Hosting | Vercel or Netlify | Free tier is enough for the MVP |
| Later | Expo / React Native | Needed for Apple HealthKit and Google Health Connect, which require a native app |

---

## 6. Risks & obligations

- **Not medical advice.** Show a clear disclaimer, use wording like "consider" rather than prescriptions, and tell the runner to see a
  professional for persistent pain, chest pain, dizziness, and similar symptoms.
- **Health data privacy.** Under GDPR, health data (HR, pain, injuries) is a special category. Get consent,
  collect only what is needed, provide export and deletion, and never sell or share it.
- **Integration terms.** The Strava API has rate limits and display rules. The Garmin Connect API needs
  business approval, and Apple HealthKit needs a native iOS app. Hence file import first.
- **False confidence.** Thresholds come from population averages. Say so in the UI and let advanced users
  adjust them.

## Sources
- Frandsen et al. "How much running is too much?" *Br J Sports Med* 2025;59(17):1203. PMID 40623829.
- Nielsen et al. "Excessive progression in weekly running distance and risk of running-related injuries." *JOSPT* 2014.
- Buist et al. "No effect of a graded training program on running-related injuries (GRONORUN)." *Am J Sports Med* 2008.
- Foster et al. Session-RPE method for monitoring training load (2001).
- Seiler, S. Work on the intensity distribution of endurance athletes (80/20).
- Riegel, P. "Athletic records and human endurance" (1981). Daniels, J. *Daniels' Running Formula* (VDOT).
