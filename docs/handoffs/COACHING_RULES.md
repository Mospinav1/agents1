# Coaching Rules (single source of truth)

Owner: **Coach Marlowe**. Everyone else reads this file but does not edit it. Send change requests through
the conductor (`docs/handoffs/OPEN_QUESTIONS.md`, "Between agents").

- Rules version: **1.0.0** (2026-12-14). Every flag the engine emits carries `rule_version: "1.0.0"`.
- Scope: v1 (manual logging, local-first PWA, beginners and race runners). See `OPEN_QUESTIONS.md`.
- Every number in this file is also in the `RulesConfig` block (§3). The engine reads numbers only from
  `RulesConfig`. Nothing in the plan may come from an LLM.
- Evidence labels: **[EVIDENCE: source, year]** means the rule rests on peer-reviewed data.
  **[CONVENTION]** means coaching convention: sensible and widely used, but not proven. Treat convention
  numbers as tunable.

Contents
1. Definitions and conventions (read first)
2. Severity levels and the flag object
3. RulesConfig (all tunable numbers)
4. R-DATA: input hygiene
5. R-SPIKE: single-session spike (primary detector)
6. R-WEEK: weekly progression
7. R-ACWR: acute:chronic ratio (info only)
8. R-GAP: return after a break
9. R-PAIN: pain overrides progression
10. R-PLAN: next-week plan generator
11. R-SAFE: plan self-check and safety text
12. Message catalogue (runner-facing text)
13. Worked examples (test cases)
14. Evidence and sources
15. Open items

---

## 1. Definitions and conventions

**D-01 Units.** Distances are integers in **metres** (`distance_m`). Durations are integers in **seconds**
(`duration_s`). Paces are in **seconds per km** (`s/km`). Display conversion (km or mi, 1 mi = 1609.344 m)
happens only in the UI. Every engine comparison uses metres.

**D-02 Dates.** Every run has a local calendar date `date` (`YYYY-MM-DD`, the runner's local time zone at
the time of the run). The engine works only on calendar dates. It never uses timestamps, so time zones and
daylight saving cannot shift anything. "Day arithmetic" means whole calendar days: `D − 30` is the date
30 days before `D`.

**D-03 Week.** A week runs **Monday to Sunday** in local dates. `monday(D)` is the Monday on or before `D`.
A week is **complete** for a calculation made on date `X` if its Sunday is before `X`.

**D-04 Ordering.** Runs are ordered by `date`, then by creation order (`created_at`, then `id`). "Previous
run" and "consecutive runs" use this order.

**D-05 Logged run.** Any run record that is not a duplicate (R-DATA-02). Logged runs count for gaps
(R-GAP) and pain sequences (R-PAIN), including runs without a distance.

**D-06 Valid run.** A logged run with `distance_m > 0` that is not marked implausible (R-DATA-03). Only
valid runs count in distance metrics: the spike baseline, weekly volume and ACWR.

**D-07 Spike baseline `B(D)`.** For a run or session on date `D`, `B(D)` is the largest `distance_m` among
valid runs with `type ≠ race` dated in the window **[D − 30, D − 1]**. That is the 30 calendar days before
`D`, **excluding `D` itself**. The window **does not combine runs**: each run counts on its own, and runs
on the same date as `D` are not part of `B(D)`. If there is no such run, `B(D)` is **undefined**. R-SPIKE-06
explains how an optional declared baseline can stand in.

**D-08 Weekly volume `vol(week)`.** The sum of `distance_m` of valid runs (races included) dated in that
week. **Week-to-date volume** at run `r` is the sum over valid runs in `r`'s week up to and including `r`
in the D-04 order.

**D-09 Active week.** A complete week with `vol > 0`.

**D-10 History start.** The date of the earliest logged run. Weeks before `monday(history start)` do not
exist for any calculation. They are neither zero weeks nor active weeks.

**D-11 Training anchor and week index.** `anchor` is the Monday of the **latest** of these:
(a) the week of the history start; (b) the week of the first run after the most recent gap of ≥ 14 days
off (R-GAP); (c) the week **after** the most recent race week (race date from the profile, in the past).
If the runner has no runs, `anchor = W` (the target week). Then
`week_index(W) = (W − anchor) / 7 + 1`, so the anchor week is index 1.
A week is a **cutback week** if `week_index mod 4 == 0` (R-PLAN-05).

**D-12 Plan base volume `V_base(W)`.** For target week `W` (a Monday):
1. Take the 4 complete weeks right before `W` (Mondays `W−28`, `W−21`, `W−14`, `W−7`).
2. Drop weeks before the history start, weeks with `vol = 0`, and weeks with index ≥ 1 under the current
   anchor that are cutback weeks (`index mod 4 == 0`).
3. Keep at most the **3 most recent** remaining weeks.
4. `V_base = floor(sum / count)`, and `base_weeks = count`. If `count = 0`, `V_base` is **undefined**.

Zero weeks are excluded on purpose: gaps are handled by R-GAP, not by dragging the average to zero.

**D-13 Weekly-check baseline `WB(week)`.** This is used by R-WEEK and R-SAFE-02. It is the mean of the
**active** weeks among the **3 complete weeks** right before the week, with cutback weeks **not**
excluded. `WB = floor(sum / count)`. It is evaluable only if `count ≥ 2`.

**D-14 Pain present.** `pain_score ≥ 2`. **Pain-free**: `pain_score` is null, 0 or 1. A null pain score
counts as 0.

**D-15 Rounding.** `floor500(x) = 500 × floor(x / 500)`. All planned distances are multiples of 500 m
(0.5 km), **always rounded down**. The only exception is a `race` session, which uses the exact race
distance. Percentages are applied as integers: `x × pct / 100`, then floored to whole metres.
Threshold comparisons use integer cross-multiplication, never floating-point division. For example, a
caution spike is `d × 100 > B × 110`.

**D-16 Percent shown to the runner.** `pct = ceil((d − B) × 100 / B)`, an integer. Ceil means a flagged
run never shows "10%".

**D-17 Reference dates for the plan.** `as_of` is the date the plan is generated. History means runs dated
on or before `as_of`; runs dated after `as_of` are ignored. The target week `W` is the **first Monday
strictly after `as_of`**. The plan is regenerated whenever history or profile changes before `W` starts.
From the first day of `W` it is **frozen**, except for R-PAIN-04.

---

## 2. Severity levels and the flag object

| Severity | Meaning | UI tone |
|----------|---------|---------|
| `info` | Context or a heads-up. No action needed. | Neutral |
| `caution` | A modest step up. Worth noticing. | Soft amber |
| `warning` | A large step up or pain. Consider easing off. | Amber |
| `high` | A very large jump or severe pain. Strongly consider easing off or getting checked. | Red. Never alarming wording. |

Ranking: `high > warning > caution > info`. At equal severity, R-PAIN outranks R-SPIKE, which outranks
R-WEEK, then R-GAP, R-ACWR and R-DATA. The UI shows the highest-ranked flag first and the rest underneath.

Flag object (engine output):
```
Flag {
  rule_id: "R-SPIKE-03",          // ID from this file
  kind: "spike" | "week" | "acwr" | "gap" | "pain" | "data" | "plan" | "safe",
  severity: "info" | "caution" | "warning" | "high",
  target: { run_id } | { planned_session_date } | { plan_week_start },
  params: { ... },                 // numbers for the message placeholders (metres, integers)
  message_key: "R-SPIKE-03.logged", // key into the §12 catalogue
  rule_version: "1.0.0"
}
```
The UI renders the message from `message_key` and `params`, formatting distances in the runner's units
with one decimal (for example `16.0 km`, `9.9 mi`) and dates as `15 Nov`.

---

## 3. RulesConfig

All percentages are integers (see D-15). The engine loads exactly this object, and tests may override fields.

```json
{
  "rule_version": "1.0.0",
  "rounding_m": 500,

  "spike": {
    "window_days": 30,
    "caution_above_pct": 110,
    "warning_above_pct": 130,
    "high_above_pct": 200,
    "min_abs_increase_m": 500,
    "exclude_race_runs_from_baseline": true,
    "declared_baseline_valid_days": 30
  },

  "week": {
    "baseline_weeks": 3,
    "min_active_weeks": 2,
    "soft_note_above_pct": 110,
    "warning_above_pct": 130,
    "min_abs_increase_m": 2000,
    "within_plan_tolerance_pct": 105
  },

  "acwr": {
    "acute_days": 7,
    "chronic_days": 28,
    "info_above_ratio_pct": 150,
    "min_history_days": 28
  },

  "gap": {
    "min_days_off": 14,
    "bands": [
      { "min_days_off": 14, "max_days_off": 27,   "start_pct": 50 },
      { "min_days_off": 28, "max_days_off": 55,   "start_pct": 35 },
      { "min_days_off": 56, "max_days_off": null, "start_pct": 25 }
    ],
    "weekly_step_pct": 15,
    "completion_pct": 80,
    "max_return_weeks": 6
  },

  "pain": {
    "present_score": 2,
    "pain_free_max_score": 1,
    "trigger_score": 4,
    "severe_score": 7,
    "lookback_days": 14,
    "severe_pause_days": 7,
    "clear_after_pain_free_runs": 2,
    "consecutive_runs": 2,
    "escalate_consecutive_runs": 3,
    "level_A_volume_pct": 90,
    "level_B_volume_pct": 70,
    "level_C_volume_pct": 0,
    "level_B_long_pct_of_B": 80,
    "midweek_level_A_session_pct": 90,
    "midweek_level_B_session_pct": 70
  },

  "data": {
    "max_distance_m": 100000,
    "min_pace_s_per_km": 150,
    "slow_pace_note_s_per_km": 1200
  },

  "plan": {
    "max_run_days": 6,
    "beginner_max_run_days": 4,
    "min_session_m": 1500,
    "increase_pct": 110,
    "completion_pct": 80,
    "cutback_every_n_weeks": 4,
    "cutback_volume_pct": 75,
    "cold_start": {
      "beginner":     { "weekly_m": 6500,  "long_m": 2500, "max_run_days": 3 },
      "intermediate": { "weekly_m": 20500, "long_m": 5500, "max_run_days": 4 },
      "advanced":     { "weekly_m": 35500, "long_m": 7500, "max_run_days": 5 }
    },
    "declared_volume_valid_days": 28,
    "weekly_ceiling_m": { "general": 40000, "5k": 50000, "10k": 60000, "half": 70000, "marathon": 90000 },
    "beginner_weekly_ceiling_m": 35000,
    "long_share_pct_by_run_days": { "1": 100, "2": 55, "3": 45, "4": 35, "5": 30, "6": 30 },
    "long_share_bonus_pct_half_marathon": 5,
    "long_ceiling_m": { "general": 16000, "5k": 14000, "10k": 18000, "half": 22000, "marathon": 32000 },
    "quality_share_max_pct": 20,
    "hard_overhead_m": 2500,
    "warmup_m": 1500,
    "cooldown_m": 1000,
    "hard_main_min_m": 2000,
    "tempo_main_max_m": { "beginner": 4000, "intermediate": 6000, "advanced": 8000 },
    "interval_rep_m": { "5k": 500, "default": 1000 },
    "interval_recovery_s": { "500": 90, "1000": 120 },
    "interval_main_max_m": { "5k": 4000, "default": 5000 },
    "interval_min_reps": 3,
    "hard_unlock_active_weeks": { "beginner": 6, "intermediate": 2, "advanced": 2 },
    "taper": {
      "marathon": [80, 65, 45],
      "half":     [75, 55],
      "10k":      [85, 60],
      "5k":       [85, 60]
    },
    "taper_hard_main_pct": 70,
    "post_race_recovery_pct": {
      "marathon": [50, 70],
      "half":     [50],
      "10k":      [70],
      "5k":       [70]
    }
  },

  "pace": {
    "riegel_exponent": 1.06,
    "race_min_m": 1500,
    "race_max_m": 42195,
    "race_valid_days": 180,
    "round_to_s": 5,
    "easy_pct_of_p10":     [120, 135],
    "long_pct_of_p10":     [120, 135],
    "recovery_pct_of_p10": [130, 145],
    "tempo_pct_of_phm":    [100, 103],
    "intervals":           "fast = P5K, slow = P10K",
    "race_pct_of_prace":   [99, 101]
  },

  "rpe": {
    "rest": null,
    "recovery":  [2, 3],
    "easy":      [3, 4],
    "long":      [3, 4],
    "tempo":     [6, 7],
    "intervals": [7, 8],
    "race":      [8, 10]
  }
}
```

The taper arrays are indexed by `weeks_to_race` from furthest to nearest. Marathon `[80, 65, 45]`
applies to weeks_to_race 2, 1, 0; the other goals' arrays apply to weeks_to_race 1, 0.
`post_race_recovery_pct` arrays apply to the 1st and 2nd week after the race week.

---

## 4. R-DATA: input hygiene  [CONVENTION]

**R-DATA-01 No-distance run.** If `distance_m` is null or 0 (a treadmill run without distance, or a
time-only entry):
- The run is a logged run, not a valid run. It counts for R-GAP and R-PAIN only.
- It is not part of `B`, weekly volume, ACWR or `V_base`. Leaving it out can only make later flags more
  sensitive, which is the conservative direction.
- No R-SPIKE or R-WEEK check runs on it.
- Emit one `info` flag, `R-DATA-01`.

**R-DATA-02 Duplicate entry.** Two logged runs are **exact duplicates** if they have the same `date`,
`distance_m`, `duration_s` (or both null) and `type`. The engine keeps the first in D-04 order and ignores
the rest everywhere. It emits `info` `R-DATA-02` on the ignored copy so the UI can offer to delete it.
Near-duplicates, where anything differs, are **not** merged. The UI should warn when saving a run with the
same date and a distance within 1% of an existing run, but that is a UI rule. The engine stays exact.

**R-DATA-03 Implausible entry.** A run is implausible if `distance_m > 100000` or, when `duration_s` is
present, its pace `duration_s × 1000 / distance_m < 150` s/km. Implausible runs are logged but not valid:
they are excluded from all distance metrics, and the engine emits `info` `R-DATA-03` asking the runner to
check the entry. A pace slower than 1200 s/km gets an `info` note but stays **valid**, because walk-run and
hiking happen. The reason is protective: a typo such as 100 km instead of 10 km must never inflate the
baseline the plan builds on.

**R-DATA-04 Future dates.** Runs dated after `as_of` (or after the device's local today) are ignored by
the engine. The UI should prevent them.

---

## 5. R-SPIKE: single-session spike (primary detector)

**[EVIDENCE: Frandsen et al., Br J Sports Med 2025;59(17):1203, PMID 40623829.]** In 5,205 runners, a
single session longer than the longest run of the previous 30 days was associated with higher injury
hazard: more than 10% longer, HR 1.64; 30–100% longer, HR 1.52; more than 100% longer, HR 2.28. The
band edges below are taken from that study. The minimum absolute increase (R-SPIKE-01, rule 3) and the
treatment of races (R-SPIKE-07) are **[CONVENTION]**.

**R-SPIKE-01 Check.** Inputs: the history (valid runs), a candidate run or session with date `D` and
distance `d` (metres, > 0), and `B = B(D)` (D-07).
1. If `B` is undefined, use R-SPIKE-05 (and R-SPIKE-06 if there is a declared baseline). There is no
   spike flag.
2. Let `inc = d − B`.
3. **No flag** if `d × 100 ≤ B × 110` **or** `inc ≤ 500`. The 500 m floor stops 1–2 km runs from being
   flagged for trivial steps. It only matters when `B < 5000`.
4. Otherwise severity:
   - **caution** (`R-SPIKE-02`) if `B × 110 < d × 100 ≤ B × 130`
   - **warning** (`R-SPIKE-03`) if `B × 130 < d × 100 ≤ B × 200`
   - **high** (`R-SPIKE-04`) if `d × 100 > B × 200`

   Boundaries: exactly 110% is no flag, exactly 130% is caution, exactly 200% is warning.
5. Every flag carries `suggested_m = floor500(max(B × 110 / 100, B + 500))`, the largest run that would
   not be flagged, rounded down.
6. The check is run separately for each run. **Runs on the same date are never combined**, and same-date
   runs are never in each other's baseline. This matches Frandsen's per-session definition. Same-day
   doubles show up in R-WEEK.

**When it runs:**
- **After:** on every logged valid run, using history before that run's date.
- **Before:** on every planned session, through the R-SAFE-01 simulation, and on any "what if" distance
  the runner types for a future date. The message variant is `.planned`.

**R-SPIKE-02/03/04** are the flags above. Message templates are in §12.

**R-SPIKE-05 No baseline.** If `B(D)` is undefined, emit `info` `R-SPIKE-05` with variant `.first_ever`
when there are no earlier logged runs at all, or `.no_recent` otherwise. The run then becomes the baseline
for later runs.

**R-SPIKE-06 Declared baseline (optional onboarding field).** [CONVENTION] If the profile has
`declared_longest_run_m` with `declared_on` date `Q`, and `D − Q ≤ 30`, then
`B(D) = max(B(D) or 0, declared_longest_run_m)`. This stops an experienced runner who has just installed
the app from being flagged against their first logged run. It needs a data-model field (see §15).

**R-SPIKE-07 Race-type runs.**
- Runs with `type = race` are **excluded from `B`**. A race must not unlock bigger training runs.
- A logged race that would trigger caution, warning or high is emitted as `info` with message variant
  `R-SPIKE-07`. Race distance is the runner's choice, and the plan handles recovery afterwards.
- A planned race session is exempt from R-SAFE-01 (see R-SAFE-01).

**Short history wording.** If the history start is after `D − 30`, the message uses
`{window_phrase} = "since you started logging on {start_date}"` instead of `"in the last 30 days"`.
Severity is unchanged.

---

## 6. R-WEEK: weekly progression

**[EVIDENCE: Nielsen et al., JOSPT 2014]** found that novices who increased weekly distance by more than
about 30% had more distance-related injuries. **[EVIDENCE: Buist et al., Am J Sports Med 2008 (GRONORUN)]**
found that a strict 10%-a-week programme did not reduce injuries, so the 10% line is only a **soft note**
here. The 2000 m floor and the within-plan suppression are **[CONVENTION]**.

**R-WEEK-01 Weekly warning.** For logged valid run `r` in week `K`:
- `WB = WB(K)` (D-13). If it is not evaluable (fewer than 2 active weeks among the previous 3), skip.
- `wtd` = week-to-date volume at `r` (D-08). `wtd_before = wtd − r.distance_m`.
- `band(x)` is: `warning` if `x × 100 > WB × 130` and `x − WB > 2000`; else `note` if
  `x × 100 > WB × 110` and `x − WB > 2000`; else `none`.
- Emit **only when the band rises** at this run (`band(wtd) > band(wtd_before)`), so a week produces at
  most one note and one warning.
- `warning` → `R-WEEK-01` (severity `warning`).

**R-WEEK-02 Soft note.** `note` → `R-WEEK-02` (severity `info`). It is **suppressed** if a stored plan exists
for week `K` and `wtd × 100 ≤ planned_volume_m × 105`. A runner following the plan should not be nagged
about following the plan.

Params: `week_total = wtd`, `week_baseline = WB`, `pct = ceil((wtd − WB) × 100 / WB)`.

---

## 7. R-ACWR: acute:chronic ratio (info only)

**[EVIDENCE, disputed: Gabbett, BJSM 2016 popularised ACWR. Lolli et al., BJSM 2019 and Impellizzeri et
al., IJSPP 2020 showed mathematical coupling and other flaws. Frandsen et al. 2025 found no clear link
with injury in runners.]** For that reason ACWR is **display only**. It never changes a plan and never
raises a flag above `info`.

**R-ACWR-01.** For date `D` (normally the date of the latest valid run):
- `acute` = sum of valid distance in **[D − 6, D]** (7 days, **including** `D`).
- `chronic28` = sum of valid distance in **[D − 27, D]** (28 days, including `D`, so it is coupled with
  `acute`; this is the conventional form).
- Computed only if the history start is on or before `D − 27` and `chronic28 > 0`.
- `ratio = acute × 4 / chronic28`, shown with 2 decimals.
- If `acute × 4 × 100 > chronic28 × 150`, emit `info` `R-ACWR-01`.

A session-RPE variant (RPE × minutes, Foster 2001) may be shown later. It is not part of v1.

---

## 8. R-GAP: return after a break

**[CONVENTION, following from R-SPIKE]** When a runner stops, the 30-day baseline (and fitness) fades.
Return-to-run fractions and the 15%-a-week ramp are coaching convention.

**R-GAP-01 Gap detection (logged run).** For logged run `r` with previous logged run `p` (D-04):
`days_off = r.date − p.date − 1`, which is the number of full days with no run in between. If
`days_off ≥ 14`, emit `info` `R-GAP-01` on `r`. Example: runs on 22 Nov and 14 Dec give
`days_off = 22 − 1 = 21`. Runs on 1 Dec and 15 Dec give `days_off = 13`, which is **not** a gap. R-SPIKE
still runs normally on `r`.

**R-GAP-02 Gap state for a plan (target week `W`).** Let `last` be the latest logged run on or before
`as_of`.
- **Ongoing gap:** `W − last.date − 1 ≥ 14`. Return mode with `k = 0`. The gap length `g` is that value.
- **Recent return:** otherwise, find the most recent consecutive pair `(p, r)` of logged runs with
  `days_off ≥ 14`. Let `R = r.date`, `g = days_off`, and `k = (W − monday(R)) / 7`. So `k = 1` when `R`
  was in the week before `W`.
- Return mode is **active** if the gap is ongoing, or if `1 ≤ k` and `start_pct(g) + 15 × k_eff < 100`
  and `k ≤ 6`. Otherwise normal rules apply.

**R-GAP-03 Return-mode targets.**
- `V_pre` = `V_base` computed for the Monday after the week that contains `p` (the last run before the
  gap). `L_pre` = the longest valid non-race run in `[p.date − 29, p.date]`. If `V_pre` is undefined,
  use cold start (R-PLAN-11) instead of return mode.
- `start_pct(g)`: 50 for 14–27 days off, 35 for 28–55, and 25 for 56 or more.
- `k_eff`: if `k = 0`, then `k_eff = 0`. Otherwise `k_eff = k` if the previous week's volume is at least
  80% of the previous step's target (`vol(W−7) × 100 ≥ 80 × V_pre × frac(k−1) / 100`), else `k − 1`.
- `frac = min(100, start_pct(g) + 15 × k_eff)`.
- Weekly target: `T_ret = V_pre × frac / 100`. If `g ≥ 56`, also take `min(T_ret, cold_start.weekly_m)`.
- Long-run cap: `L_ret = floor500(L_pre × frac / 100)`.
- **No hard sessions** in return mode.
- The anchor resets to `monday(R)` (D-11).
- Emit plan-level `info` `R-GAP-03`.

---

## 9. R-PAIN: pain overrides progression

**[CONVENTION / clinical common sense]** No study gives these exact numbers. They are deliberately
protective. **Pain overrides every other rule. No rule may increase load while a pain trigger of 4/10 or
more is in the lookback window.**

**R-PAIN-01 Single-run pain.**
- `pain_score` 4–6: `warning` `R-PAIN-01` on the run.
- `pain_score ≥ 7`: `high` `R-PAIN-01` (variant `.severe`), with the R-PAIN-05 escalation text attached.

**R-PAIN-02 Consecutive pain.** If the run and the previous logged run (D-04) both have pain present
(`≥ 2`), emit `warning` `R-PAIN-02` with `count` = the length of the current streak of consecutive
pain-present runs. If `count ≥ 3`, attach the R-PAIN-05 text. If R-PAIN-01 also fires on the same run,
emit both.

**R-PAIN-03 Pain level for a plan (target week `W`).** Triggers are runs dated in `[W − 14, W − 1]` that
fired R-PAIN-01 or R-PAIN-02.
- A trigger is **cleared** if the 2 most recent logged runs before `W` are both after the trigger run and
  both pain-free (D-14).
- Level of an **uncleared** trigger:
  - **C (pause):** `pain_score ≥ 7` and the trigger is dated in `[W − 7, W − 1]`.
  - **B (reduce):** any `pain_score ≥ 4`, including a ≥ 7 trigger dated in `[W − 14, W − 8]`.
  - **A (hold):** R-PAIN-02 with all scores below 4.
- Pain level = the highest level among uncleared triggers. If every trigger is cleared but one had
  `pain_score ≥ 4`, the level is **H (hold-after-clearance)**.

Effects (applied after every other volume rule, R-PLAN-02 step C):

| Level | Weekly target T | Hard sessions | Long-run cap | Session types |
|-------|-----------------|---------------|--------------|---------------|
| C | 0: every day is rest | 0 | none | rest only |
| B | `min(T, V_ref × 70 / 100)` | 0 | `floor500(B_plan × 80 / 100)` | easy / long, RPE ≤ 4 |
| A | `min(T, V_ref × 90 / 100)` | 0 | `floor500(B_plan)` (no step up) | easy / long |
| H | `min(T, V_ref)` (no increase) | normal | normal | normal |

`V_ref = V_base(W)` if defined, else `T`. `B_plan` is defined in R-PLAN-06. If `B_plan` is undefined, use
the cold-start long run.

**R-PAIN-04 Mid-week override.** If a run logged during the current, frozen plan week fires R-PAIN-01 or
R-PAIN-02, every remaining planned session dated **after** that run is rewritten immediately:
- Level C (≥ 7): every remaining session becomes rest.
- Level B (4–6): each run becomes `easy` at `floor500(d × 70 / 100)`; hard sessions become easy;
  sessions under 1500 m become rest.
- Level A: as for level B, at 90%.

Sessions are never moved or added. This is the one exception to plan freezing (D-17).

**R-PAIN-05 Escalation text (red flags).** This is static text. Show it:
(a) with every R-PAIN-01 `.severe` flag; (b) with R-PAIN-02 when `count ≥ 3`; (c) permanently on the pain
entry form and on the Safety/About screen. The text points to professionals and never names a diagnosis.
See §12.

---

## 10. R-PLAN: next-week plan generator

### R-PLAN-01 Inputs and output

Inputs: the runs history (on or before `as_of`); the profile (`experience_level` = beginner, intermediate
or advanced; `goal_type` = general, 5k, 10k, half or marathon; optional `race_date` and
`race_distance_m`; `days_per_week` from 1 to 7; `long_run_day` from Mon to Sun, default Sun; optional
`recent_race_distance_m`, `recent_race_time_s` and `recent_race_date`; optional
`declared_longest_run_m`, `declared_weekly_m` and `declared_on`); the previous week's stored plan if one
exists (`planned_volume_m`); `as_of`; and `RulesConfig`.

Output:
```
PlanWeek {
  week_start: "YYYY-MM-DD" (Monday = W),
  week_index: int,
  mode: "cold_start" | "short_history" | "normal" | "hold" | "cutback" | "return"
        | "taper" | "race_week" | "post_race" | "pain_hold" | "pain_pause",
  phase: "base" | "build" | "cutback" | "taper" | "race" | "recovery" | "return",
  target_volume_m: int,     // T after all caps (a ceiling)
  planned_volume_m: int,    // sum of session distances, ≤ target_volume_m, except that a race session adds its distance on top
  sessions: [7 × PlannedSession] (Mon..Sun, exactly one entry per day),
  notes: [Flag]             // plan-level info flags (§12), plus R-SAFE-01 notes
}
PlannedSession {
  date, day: "Mon".."Sun",
  type: "rest" | "easy" | "long" | "tempo" | "intervals" | "recovery" | "race",
  distance_m: int | null,   // multiple of 500; null for rest; exact race distance for race
  target_pace_s_per_km: { fast: int, slow: int } | null,   // null without a valid race time
  target_rpe: { min: int, max: int } | null,               // null for rest
  structure: string | null, // for tempo/intervals, see R-PLAN-08
  purpose: string,
  flags: [Flag]
}
```
`target_rpe` is **always** filled for run days. Pace is added when R-PLAN-09 allows it. `phase` mapping:
cold_start/short_history/normal/hold → `base` for the general goal and `build` otherwise; cutback →
`cutback`; return → `return`; taper → `taper`; race_week → `race`; post_race, pain_hold and pain_pause →
`recovery`.

### R-PLAN-02 Weekly volume target T  (algorithm)

`V_base`, `base_weeks`: see D-12. `V_peak` = `V_base` computed for the Monday of the **first taper week**,
which is `race_week_monday − 7 × (taper_length − 1)`. `weeks_to_race = (monday(race_date) − W) / 7`.

**Step A: mode** (the first match wins):
1. **race_week**: `weeks_to_race = 0`. `T = V_peak × taper[last] / 100`, covering non-race sessions only.
2. **taper**: `1 ≤ weeks_to_race < taper_length`, where taper_length is 3 for marathon and 2 for the
   others. `T = V_peak × taper[i] / 100`.
3. **post_race**: the race week was `W − 7` (or `W − 14` for a marathon).
   `T = V_peak × post_race_recovery_pct[j] / 100`. No hard sessions.
4. **return**: R-GAP return mode is active. `T = T_ret`.
5. **short_history / cold_start**: `V_base` is undefined, or `base_weeks < 2`.
   `T = max(V_base or 0, T_cold)`, where `T_cold = declared_weekly_m` if it was declared within the last
   28 days (capped by the weekly ceiling), else `cold_start[level].weekly_m`. No increase.
   The mode is `cold_start` if there are no logged runs at all.
6. **cutback**: `week_index(W) mod 4 == 0`. `T = V_base × 75 / 100`.
7. **normal**:
   - `T = V_base × 110 / 100` if **every** condition holds: (i) `base_weeks ≥ 2`; (ii) the last week was
     completed: `vol(W−7) ≥ 80%` of the stored plan's `planned_volume_m` or, if there is no stored plan,
     of `V_base`; (iii) no R-SPIKE `warning` or `high` on any run in week `W−7`; (iv) pain level is none.
   - Otherwise mode = `hold`. If (ii) failed and a stored plan exists,
     `T = min(V_base, previous planned_volume_m)`. Otherwise `T = V_base`.

In modes 1–3, if return mode is also active, `T = min(T, T_ret)`. If `V_peak` is undefined, use `T_cold`.

**Step B: ceiling.** `T = min(T, weekly_ceiling_m[goal])`. For beginners, also `min(T, 35000)`.

**Step C: pain** (R-PAIN-03). Apply the level's T rule. Level C means `mode = pain_pause` and all 7 days
are rest. Level A or B means `mode = pain_hold`.

`increase_pct = 110` over a 3-week mean gives about 5% a week over the previous week in steady state,
which sits within the research brief's "about 5–10%". **[CONVENTION]**

### R-PLAN-03 Run days n and hard sessions h

- `n = min(days_per_week, 6)`. This guarantees at least one rest day.
- For beginners, `n = min(n, 4)`. In cold_start or short_history modes, `n = min(n, cold_start[level].max_run_days)`.
- Then, while `n > 1` and `floor(T / 500) < 3 × n`, reduce `n` by 1, so the average session is at least
  1500 m. If `T < 1500`, there are no runs and every day is rest.
- `h` = 0 if any of these hold: the beginner has fewer than 6 active weeks, or a non-beginner has fewer
  than 2; mode is return, race_week, post_race, pain_hold or pain_pause; or `n ≤ 2`.
  Otherwise h = 1 if `n ≤ 4`, if goal = general, or if mode is cutback, taper or hold. Otherwise h = 2
  (n ≥ 5).
  Active weeks are counted over all time since the history start. **[CONVENTION]** Beginners get no hard
  sessions for the first 6 weeks, matching the brief's 4–6 weeks; the conservative end was chosen.

### R-PLAN-04 Day pattern (no back-to-back hard days, at least 1 rest day)

Base patterns assume a **Sunday** long run (`*` = hard slot, in priority order):

| n | Run days (long run = Sun) | Hard slots |
|---|---------------------------|-----------|
| 1 | Sun | none |
| 2 | Wed, Sun | none |
| 3 | Tue, Thu, Sun | Tue |
| 4 | Tue, Thu, Sat, Sun | Tue |
| 5 | Tue, Wed, Thu, Sat, Sun | Tue, Thu |
| 6 | Tue, Wed, Thu, Fri, Sat, Sun | Tue, Thu |

For another `long_run_day` L (Mon = 0 … Sun = 6), shift every day: `new = (old + L + 1) mod 7`. Relative
spacing is cyclic, so after the shift there are still no two hard days in a row and no hard day next to
the long run. Hard slots beyond `h` become easy. If slot Monday is hard and the previous Sunday (`W − 1`)
has a logged `tempo`, `intervals`, `race` or `long` run, that slot becomes easy. Hard days are `tempo`,
`intervals` and `race`.

### R-PLAN-05 Cutback week  [CONVENTION]

**Every 4th week** (3 build weeks, then 1 cutback), counted with `week_index` from the anchor (D-11):
index 4, 8, 12 … Volume is 75% of `V_base` (a 25% drop, inside the brief's 20–30%). At most 1 hard
session. Cutback weeks are excluded from later `V_base` calculations (D-12), so the next build week
starts from the pre-cutback level instead of stalling. The week index restarts after a gap return or a
race. Taper and race weeks override cutback.

### R-PLAN-06 Long run

`B_plan = B(W)`: the longest valid non-race run in `[W − 30, W − 1]`. R-SPIKE-06 applies.
The long run is the session on the long-run day: the `long_run_day` slot (shifted pattern), or the only
session if `n = 1`.
```
share   = long_share_pct_by_run_days[n] + (5 if goal in {half, marathon} else 0)
long_m  = min( floor500(T × share / 100),
               spike_cap,                      // floor500(max(B_plan × 110/100, B_plan + 500)); if B_plan undefined: cold_start[level].long_m
               long_ceiling_m[goal],
               L_ret        (return mode only),
               pain cap     (R-PAIN-03, levels A/B) )
```
The long run is never more than 110% of the longest run in the last 30 days, as R-SPIKE requires. The
share cap **[CONVENTION]** follows the brief (25–30% of the week, higher for marathon plans), relaxed
for 2–4 run days, where 30% is arithmetically impossible. Race week has no long run.

### R-PLAN-07 Intensity split (80/20)

**[EVIDENCE: Seiler & Kjerland, Scand J Med Sci Sports 2006; Stöggl & Sperlich, Front Physiol 2014;
the 80/20 figure is Seiler's observational heuristic.]** Quality distance, meaning the main sets of tempo
and interval sessions (warm-up and cool-down excluded), is at most 20% of `T`, across at most `h` sessions.

### R-PLAN-08 Hard sessions

For each hard slot, choose the type:
- h = 2: for 5k and 10k goals, intervals in the first slot and tempo in the second. For half and marathon
  goals, tempo first and intervals second.
- h = 1: general → tempo. 5k/10k → intervals if `week_index` is odd, tempo if even. Half/marathon → tempo
  if odd, intervals if even. Taper → tempo.

Main-set budget per session: `budget = min(T × 20 / 100 / h, main_max)`, where `main_max` is
`tempo_main_max_m[level]` for tempo and `interval_main_max_m[goal or default]` for intervals. In taper
weeks, `budget = budget × 70 / 100`.
- Tempo: `main = floor500(budget)`.
- Intervals: `rep = interval_rep_m` (500 for 5k, otherwise 1000). `reps = floor(budget / rep)`.
  If `reps < 3`, the session becomes tempo with `main = floor500(budget)`. Otherwise `main = reps × rep`.
- If `main < 2000`, the slot becomes an easy session.
- Session `distance_m = main + 2500` (1500 m warm-up, 1000 m cool-down). Interval recoveries are 90 s
  (500 m reps) or 120 s (1000 m reps) of **walking or very easy jogging, not counted in distance**.
- If the session distance would be longer than the long run, reduce `main` in steps of `rep` or 500 until
  it is not. Below 2000, the slot becomes easy.
- `structure` text: tempo `"1.5 km easy warm-up, {main} at tempo effort, 1 km easy cool-down"`;
  intervals `"1.5 km easy warm-up, {reps} × {rep} m at interval effort with {rec} s walk/jog recovery
  (not counted), 1 km easy cool-down"`.

### R-PLAN-08b Easy sessions (allocation)

`units = floor(T / 500)`. `remaining = units − long/500 − Σ hard/500`. Spread `remaining` units across the
easy slots evenly: each gets `floor(remaining / n_easy)`, and the leftover units go one each to the easy
slots in **day order (earliest first)**. Cap each easy session at the long-run distance; units above the
cap are dropped, not moved. If any easy session is under 1500 m and `n > 1`, reduce `n` by 1 and restart
from R-PLAN-03. `planned_volume ≤ T` always holds.

Type `recovery` (RPE 2–3) replaces `easy` for every non-long run in `pain_hold` and `post_race` modes.

### R-PLAN-09 Pace targets (Riegel) with RPE fallback

**[EVIDENCE: Riegel, American Scientist 1981]** gives `T2 = T1 × (D2 / D1)^1.06`. It is less accurate
when predicting much longer distances (for example 5K → marathon). Show it as a guide.

A race time is **usable** if `1500 ≤ recent_race_distance_m ≤ 42195`, `recent_race_time_s > 0`, and
(`recent_race_date` is within 180 days of `as_of`, **or** `recent_race_date` is not stored; see §15).
Otherwise every pace is `null` and only RPE is shown.

Predicted pace for distance X: `P_X = T1 × (X / D1)^1.06 / (X / 1000)` s/km. Use `P10 = P_10000`,
`P5K = P_5000`, `PHM = P_21097.5`, `Prace = P_race_distance`.

| Type | fast | slow | RPE |
|------|------|------|-----|
| easy | P10 × 1.20 | P10 × 1.35 | 3–4 |
| long | P10 × 1.20 | P10 × 1.35 | 3–4 |
| recovery | P10 × 1.30 | P10 × 1.45 | 2–3 |
| tempo | PHM × 1.00 | PHM × 1.03 | 6–7 |
| intervals | P5K | P10 | 7–8 |
| race | Prace × 0.99 | Prace × 1.01 | 8–10 |
| rest | null | null | null |

Round each bound to the **nearest 5 s**, with halves rounding up. For beginners with no race time, the
easy and long purpose text adds "Run/walk is fine (for example 1 minute running, 1 minute walking)."

### R-PLAN-10 Taper, race week and post-race  **[EVIDENCE: Bosquet et al., Med Sci Sports Exerc 2007 (meta-analysis): about a 2-week taper, cutting volume roughly 41–60% while keeping intensity, gave the best results. The exact percentages per week are CONVENTION.]**

- Taper length: marathon 3 weeks (weeks_to_race 2, 1, 0); half, 10k and 5k 2 weeks (1, 0).
  Volume: marathon 80% / 65% / 45%, half 75% / 55%, 10k and 5k 85% / 60% of `V_peak`.
- Taper weeks before race week: at most 1 hard session (tempo) with the main set at 70%.
- **Race week:** the `race` session goes on `race_date` with `distance_m = race_distance_m` (exact),
  pace from Prace if usable, and RPE 8–10. Run days on or after `race_date − 1` that are not the race
  become rest. Days after the race in the same week are rest. There is no long run. Other pattern days
  before `race_date − 1` are easy, sharing `T` (R-PLAN-08b, capped at `spike_cap`).
- **Post-race:** 1 recovery week (2 for a marathon) at the percentage in the config, no hard sessions,
  recovery type. The anchor resets to the week after the race week.
- Requires `race_date` **and** `race_distance_m`. If `race_date` is set and more than taper_length weeks
  away, normal rules apply.

### R-PLAN-11 Cold start and short history  [CONVENTION]

| Level | Weekly T | Long run | Max run days | Resulting default week (Sun long run) |
|-------|----------|----------|--------------|-------------------------------------|
| beginner | 6500 | 2500 | 3 | Tue 2.0 easy, Thu 2.0 easy, Sun 2.5 long |
| intermediate | 20500 | 5500 | 4 | Tue 5.0, Thu 5.0, Sat 5.0, Sun 5.5 long |
| advanced | 35500 | 7500 | 5 | Tue/Wed/Thu/Sat 7.0, Sun 7.5 long |

These fall out of the normal allocation, with the cold-start long run as `spike_cap` when `B_plan` is
undefined. They also pass R-SAFE-01, because each long run is within `max(110%, +500 m)` of the easy runs
before it. No hard sessions (R-PLAN-03). Emit plan-level `info` `R-PLAN-11`.

### R-PLAN-12 Missed sessions are not made up  [CONVENTION]

- The engine never adds distance to a later session, or adds a session, to cover a missed one. Week `W`
  depends only on R-PLAN-02 to R-PLAN-11.
- An incomplete last week (below 80% of plan) means mode `hold`, with no increase (R-PLAN-02 step 7).
- Plan-level `info` `R-PLAN-12` is emitted when mode = `hold` because of an incomplete week.

### R-PLAN-13 Order of operations (summary for Cadence)

1. Clean data (R-DATA). 2. Pain level (R-PAIN-03). 3. Gap state (R-GAP-02). 4. Anchor and week index
(D-11). 5. `V_base`, `V_peak`, `B_plan`. 6. T (R-PLAN-02). 7. n and h (R-PLAN-03). 8. Pattern
(R-PLAN-04). 9. Long run (R-PLAN-06). 10. Hard sessions (R-PLAN-08). 11. Easy allocation (R-PLAN-08b),
with the n-reduction loop. 12. R-SAFE-01 clamp. 13. R-SAFE-02. 14. Paces and RPE (R-PLAN-09).
15. Purpose text (§12). 16. Notes.

---

## 11. R-SAFE: plan self-check and safety text

**R-SAFE-01 No planned session may trigger R-SPIKE.** After allocation, walk the sessions in **date
order**. For each run session `s` on date `D` with distance `d`:
- Compute `B_s` = the longest of (a) valid non-race history runs dated in `[D − 30, D − 1]` and (b) the
  planned sessions of this week dated before `D` (after their own clamping, non-race), plus R-SPIKE-06
  if it applies.
- If `B_s` is undefined, it passes. Otherwise `cap_s = floor500(max(B_s × 110 / 100, B_s + 500))`.
- If `d > cap_s`: easy, long or recovery → `d = cap_s`. Tempo or intervals → reduce `main` to fit
  `cap_s − 2500` (R-PLAN-08 rules). If that is impossible, the session becomes easy at `cap_s`.
- **Removed distance is not moved elsewhere.** `planned_volume` goes down.
- Each clamp emits a session-level `info` `R-SAFE-01` with `old_m`, `new_m` and `baseline_m`.

This catches what the plan-time cap (R-PLAN-06, measured at `W`) cannot: an old long run dropping out of
the 30-day window before the session's own date.

**Exemption:** a `race` session placed from the runner's own `race_date` is not engine-generated, so it
is not clamped. It is still checked, and any spike result is shown as `info` `R-SPIKE-07`.
**This is the only exception and needs conductor/owner acknowledgement (§15).**

Invariant for Sentinel: for every generated plan and every non-race session,
`R-SPIKE-01(history ∪ earlier planned sessions, D, d)` returns no flag.

**R-SAFE-02 Plan week vs R-WEEK.** If `WB(W)` is evaluable and the plan would hit the R-WEEK warning band
(`planned × 100 > WB × 130` and `planned − WB > 2000`), remove 500 m units until it would not. Take them
first from easy sessions (latest date first), then from the hard main sets (one rep or 500 m at a time),
then from the long run. Never drop a session below 1500 m: turn it into rest instead.

**R-SAFE-03 Disclaimer.** The text in §12 is shown at onboarding (it must be acknowledged before the first
plan), in the footer of the plan screen, and on the About/Safety screen.

**R-SAFE-04 Population averages note.** Shown wherever thresholds appear (the flag detail sheet): "These
checks are based on averages from groups of runners. Your body may differ, so treat them as a guide."

**R-SAFE-05 Engine purity.** Every check is a deterministic pure function of (history, profile,
previous plan, `as_of`, `RulesConfig`). The same inputs always give the same output.

---

## 12. Message catalogue

Placeholders in `{braces}`. Distances are formatted by the UI. Tone: plain, calm, "consider" rather than
"must". No diagnoses.

`{window_phrase}` = `in the last 30 days` | `since you started logging on {start_date}`.
`{location_phrase}` = ` ({location})` or empty.

### Flags on runs and sessions

| message_key | Severity | Text |
|-------------|----------|------|
| R-SPIKE-02.logged | caution | Today's {distance} run is {pct}% longer than your longest run {window_phrase} ({baseline}). A small step up like this is often fine. Keep your next run or two easy and notice how your body feels. |
| R-SPIKE-02.planned | caution | This {distance} run would be {pct}% longer than your longest run {window_phrase} ({baseline}). Consider keeping it to about {suggested} for now. |
| R-SPIKE-03.logged | warning | Today's {distance} run is {pct}% longer than your longest run {window_phrase} ({baseline}). In research, single-run jumps this size were linked with more running injuries. Consider taking the next few days easy and building up in smaller steps (about {suggested} next time). |
| R-SPIKE-03.planned | warning | This {distance} run would be {pct}% longer than your longest run {window_phrase} ({baseline}). That's a big step in one go. Consider about {suggested} instead. |
| R-SPIKE-04.logged | high | Today's {distance} run is more than double your longest run {window_phrase} ({baseline}). Jumps this big were the ones most linked with injury in research. Consider an easy day or a rest day next, and build up in smaller steps (about {suggested} for your next longer run). |
| R-SPIKE-04.planned | high | This {distance} run would be more than double your longest run {window_phrase} ({baseline}). Consider about {suggested} instead and building up over a few weeks. |
| R-SPIKE-05.first_ever | info | Nice start. This run is your starting point: future runs will be compared with your longest recent run. |
| R-SPIKE-05.no_recent | info | This is your first run in over 30 days, so there's nothing recent to compare it with. It becomes your new starting point. |
| R-SPIKE-07 | info | Race day: {distance} is {pct}% longer than your longest training run {window_phrase} ({baseline}). That's normal for a race. Give yourself some extra easy days afterwards. |
| R-WEEK-01 | warning | So far this week you've run {week_total}, {pct}% more than your recent weekly average of {week_baseline}. Research on newer runners links weekly increases above about 30% with more injuries. Consider keeping the rest of this week short and easy. |
| R-WEEK-02 | info | You're {pct}% above your recent weekly average ({week_baseline}) this week. That's often fine. Just keep an eye on how your legs feel. |
| R-ACWR-01 | info | Your last 7 days ({acute}) are {ratio} times your average week over the last 4 weeks ({chronic_week}). This number is for information only; experts disagree on how useful it is. |
| R-GAP-01 | info | Welcome back. It's been {days_off} days since your last run. Fitness returns quicker than it was built, but tendons and bones like a gradual return, so your plan will rebuild step by step. |
| R-PAIN-01 | warning | You reported pain of {score}/10{location_phrase}. Your plan won't increase, and your next sessions will be shorter and easy, until you've had two pain-free runs. If the pain persists, gets worse, or changes how you run, consider seeing a qualified health professional such as a doctor or physiotherapist. |
| R-PAIN-01.severe | high | You reported pain of {score}/10{location_phrase}. We've paused running in your plan for now. Please consider getting this checked by a qualified health professional, such as a doctor or physiotherapist, before you run again. |
| R-PAIN-02 | warning | You've reported pain on {count} runs in a row{location_phrase}. Your plan will hold steady and stay easy until you've had two pain-free runs. If it keeps coming back, consider having it checked by a qualified health professional. |
| R-DATA-01 | info | This run has no distance, so it isn't counted in your weekly distance or jump checks. It still counts as a run. |
| R-DATA-02 | info | This looks like a copy of another run on {date} with the same distance and time, so we've counted it once. Delete one if it was entered twice. |
| R-DATA-03 | info | This entry looks unusual ({reason}). Please check the distance and time. Until it's corrected, it isn't used in your totals, checks or plan. |
| R-SAFE-01 | info | We set this run at {new} rather than {old}, so it stays a small step from your longest run in the 30 days before it ({baseline}). |

### Plan-level notes (info)

| message_key | Text |
|-------------|------|
| R-PLAN-11 | A gentle starting week based on your experience level. Once you've logged a couple of weeks, your plan will be built from your own runs. |
| R-PLAN-02.hold | This week holds steady rather than increasing. That's normal after a lighter week or a big jump. |
| R-PLAN-12 | Last week was lighter than planned. There's no need to make up missed runs, so this week simply holds steady. |
| R-PLAN-05 | A planned easier week (about 25% less running). Lighter weeks help your body absorb training. Next week builds again. |
| R-PLAN-10.taper | Your race is {weeks} week(s) away. Running a bit less now helps you arrive fresh; a little faster running keeps you sharp. |
| R-PLAN-10.race_week | Race week: short easy runs and plenty of rest. Good luck on {race_date}. |
| R-PLAN-10.post_race | A recovery week after your race. Keep everything easy and enjoy it. |
| R-GAP-03 | You're rebuilding after {days_off} days off. This week is about {frac}% of your usual running before the break. |
| R-PAIN-03.hold | Because of the pain you reported, this week stays easy with no increases. Stop and rest if pain reaches 4/10 or more. |
| R-PAIN-03.pause | Because of the pain you reported, there's no running in your plan this week. Rest, and consider getting it checked by a qualified health professional before you start again. |

### Purpose text (per session type)

| type | purpose |
|------|---------|
| rest | Rest: recovery is when your body adapts to training. |
| easy | Aerobic base: easy, conversational running. |
| recovery | Recovery: very easy and relaxed. |
| long | Endurance: steady time on your feet at an easy effort. |
| tempo | Threshold: comfortably hard, controlled running. |
| intervals | Speed: faster repeats with easy recoveries. |
| race | Race day: start steady and enjoy it. |

### R-PAIN-05 Escalation text (static)

> **When to get help.** Stop running and seek urgent medical help if you have chest pain or pressure,
> fainting or feeling close to fainting, severe shortness of breath, or a racing or irregular heartbeat.
> Consider seeing a qualified health professional, such as a doctor or physiotherapist, if pain makes you
> limp, changes how you run, gets worse as you run, wakes you at night, comes with swelling, numbness or
> tingling, or has not improved after about a week. This app cannot assess injuries.

### R-SAFE-03 Disclaimer (static)

> This app offers general training suggestions, not medical advice. Its checks and plans are based on
> research averages and coaching convention and cannot account for your health history. If you have a
> heart condition, chest pain, dizziness, a recent injury or other health concerns, check with a doctor
> before starting or changing your training. Stop and seek help if something feels wrong.

---

## 13. Worked examples (test cases)

Dates are 2026–27 local dates. 2026-11-02, 11-09, 11-16, 11-23, 11-30, 12-07, 12-14, 12-21 and 12-28 are
Mondays. Distances are in metres. Unless stated otherwise, pain = 0 and type = easy (long runs on Sunday
have type long).

**Shared history H-A** (intermediate, steady 21000 m a week). For each week starting 11-02, 11-09, 11-16,
11-23 and 11-30: Tue 5000, Thu 6000, Sun 10000 (long). The dates are 11-03/05/08, 11-10/12/15,
11-17/19/22, 11-24/26/29 and 12-01/03/06. History start = 11-03, so anchor = 11-02 (week index 1).
"H-A+" also adds week 12-07 (12-08 5000, 12-10 6000, 12-13 10000), and "H-A++" adds week 12-14 the same
way (12-15, 12-17, 12-20).

### Detector examples

**EX-01 Normal progression (no flags).** H-A, plus 12-08 5000 and 12-10 6000. Run under test: **12-13,
10500**.
- `B` window [11-13, 12-12] → B = 10000. 10500 × 100 = 1,050,000 ≤ 1,100,000 → no spike.
- WB(week 12-07) = mean(21000, 21000, 21000) = 21000. wtd = 21500 → 102% → no R-WEEK.
- ACWR: acute [12-07, 12-13] = 21500; chronic28 [11-16, 12-13] = 63000 + 21500 = 84500; ratio =
  21500 × 4 / 84500 = 1.02 → no flag.
- **Expected: no flags.** Metrics: B = 10000, acwr = 1.02.

**EX-02 Exact boundary, 110%.** Same as EX-01, but the run under test is **12-13, 11000**.
- 11000 × 100 = 1,100,000, not > 10000 × 110 = 1,100,000 → **no flag**. wtd 22000 → 104.8% → none.
- Variant **11001** → 1,100,100 > 1,100,000 and inc 1001 > 500 → **caution R-SPIKE-02**, pct =
  ceil(10.01) = **11**, suggested = 11000.
- Variant 13000 (exactly 130%) → **caution**. Variant 20000 (exactly 200%) → **warning**.

**EX-03 Caution band.** Same base, run under test **12-13, 12000**.
- 120% → **caution R-SPIKE-02**, pct 20, baseline 10000, suggested 11000.
- wtd 23000; 23000 × 100 = 2,300,000 ≤ 21000 × 110 = 2,310,000 → no R-WEEK.
- ACWR = 23000 × 4 / 86000 = 1.07 → none.
- **Expected: [caution R-SPIKE-02].**

**EX-04 Warning band.** Same base, run under test **12-13, 15000**.
- 150% → **warning R-SPIKE-03**, pct 50, suggested 11000.
- wtd 26000 vs WB 21000: 123.8% and +5000 > 2000 → band rises from none (wtd_before 11000) to note →
  **info R-WEEK-02**, pct 24. There is no stored plan, so it is not suppressed.
- ACWR = 26000 × 4 / 89000 = 1.17 → none.
- **Expected: [warning R-SPIKE-03, info R-WEEK-02].**

**EX-05 High band.** Same base, run under test **12-13, 21000**.
- 210% → **high R-SPIKE-04**, suggested 11000.
- wtd 32000 vs 21000: 152.4% and +11000 → **warning R-WEEK-01**, pct 53.
- ACWR = 32000 × 4 / 95000 = 1.35 → none.
- **Expected: [high R-SPIKE-04, warning R-WEEK-01].**

**EX-06 First run ever, then a short-history spike.** Empty history.
- Run **12-14, 3000** → B undefined, no earlier runs → **info R-SPIKE-05.first_ever**. R-WEEK is not
  evaluable. ACWR is not computed.
- Run **12-16, 4000** → B = 3000; 4000 × 100 = 400,000 > 3000 × 130 = 390,000, inc 1000 > 500 →
  **warning R-SPIKE-03**, pct = ceil(33.3) = 34, window_phrase = "since you started logging on 14 Dec",
  suggested = floor500(max(3300, 3500)) = 3500.
- Variant: run **12-16, 3500** → inc 500 ≤ 500 → **no flag**.
- Variant with R-SPIKE-06: the profile declares `declared_longest_run_m = 8000` on 12-14 → B(12-16) = 8000
  → 4000 → no flag.

**EX-07 Return after a 3-week gap (detector and plan).** History = H-A weeks 11-02 to 11-16 only (last
run 11-22, 10000). Then run **12-14, 6000**. Plan `as_of` = 12-20, W = 12-21. Profile: intermediate,
10k, 3 days, long run Sunday.
- Detector on 12-14: days_off = 22 − 1 = **21** → **info R-GAP-01**. B window [11-14, 12-13] → 10000 → no
  spike. WB: weeks 11-23, 11-30 and 12-07 all zero → not evaluable. ACWR = 6000 × 4 / 27000 = 0.89.
  **Expected: [info R-GAP-01].**
- Plan: R = 12-14, k = (12-21 − 12-14) / 7 = 1. g = 21 → start_pct 50. V_pre = V_base(11-23) = 21000.
  L_pre = 10000. Completion check: vol(12-14 week) 6000 × 100 = 600,000 < 80 × 21000 × 50 / 100 =
  840,000 → k_eff = 0 → frac 50.
- T = 10500. n = 3, h = 0 (return). Long = min(floor500(10500 × 45%) = 4500, spike cap (B_plan 10000)
  11000, ceiling 18000, L_ret 5000) = **4500**. Units 21 − 9 = 12 → Tue 3000, Thu 3000.
- R-SAFE-01: Thu 12-24 B = 6000 → ok. Sun 12-27 window [11-27, 12-26] → B = 6000 → cap 6600 → 4500 ok.
- **Expected plan:** Mon rest, Tue easy 3000, Wed rest, Thu easy 3000, Fri rest, Sat rest, Sun long 4500;
  target 10500, planned 10500, mode `return`, week_index 2 (anchor 12-14), no hard sessions, note
  R-GAP-03 (frac 50).

**EX-08 Pain override (4–6/10).** H-A, plus 12-08 5000 (pain 0), **12-10 6000 pain 5 "left shin"**, and
12-13 10000 (pain 0). Plan `as_of` 12-13, W = 12-14 (index 7). Profile as in EX-07.
- Detector on 12-10: **warning R-PAIN-01** (score 5, location left shin).
- Pain level: the trigger 12-10 is in [11-30, 12-13] and not cleared (only one pain-free run after it) →
  **level B**.
- V_base(12-14): weeks 11-16, 11-30, 12-07 (11-23 is index 4 and excluded) → 21000. Step 7 condition (iv)
  fails (pain), so the mode would be hold with T = 21000. Step C, pain B: T = min(21000, 21000 × 70%) =
  **14700**. h = 0.
- Long = min(floor500(14700 × 45%) = 6500, spike cap 11000, pain-B cap floor500(10000 × 80%) = 8000) =
  **6500**. Units 29 − 13 = 16 → Tue 4000, Thu 4000, both type **recovery**.
- **Expected plan:** total 14500 (≤ 14700, below last week's 21000), no tempo or intervals, mode
  `pain_hold`, note R-PAIN-03.hold.
- **Variant A (consecutive niggles):** the 12-08 run has pain 2 and the 12-10 run pain 3 (12-13 pain 0).
  12-10 → **warning R-PAIN-02** (count 2). Level A: T = min(21000 (hold), 18900) = 18900. Long =
  min(floor500(8505) = 8500, floor500(B_plan 10000) = 10000) = 8500. Units 37 − 17 = 20 → Tue 5000,
  Thu 5000 (recovery). Total 18500.
- **Variant H:** pain 5 on 12-10, then pain-free runs on 12-12 and 12-13 → cleared, but a ≥ 4 trigger is in
  the window → level H → step 7 gives hold (T = 21000), and level H keeps T = min(21000, 21000) =
  **21000** (no increase). Hard sessions are allowed.

**EX-09 Weekly jump >30% without any single-run spike.** H-A, then 12-07 8000, 12-08 8000, 12-09 8000,
12-10 8000.
- Each run: 8000 ≤ B 10000 → no spike.
- 12-09: wtd 24000 vs WB 21000 = 114%, +3000 → **info R-WEEK-02** (pct 15). ACWR = 40000 × 4 / 103000 =
  1.55 → **info R-ACWR-01**.
- 12-10 (run under test): wtd 32000 = 152%, +11000 → band rises from note to warning → **warning
  R-WEEK-01** (pct 53). ACWR acute [12-04, 12-10] = 42000, chronic28 [11-13, 12-10] = 105000 → ratio
  1.60 → **info R-ACWR-01**.
- **Expected on 12-10: [warning R-WEEK-01, info R-ACWR-01].** There is no repeat R-WEEK-02.

### Plan examples

**EX-10 Cutback week.** H-A++ (6 complete weeks plus week 12-14 at 21000). The stored plan for 12-14 had
`planned_volume_m` 23000, so 21000 ≥ 18400 counts as completed. Profile: intermediate, 10k, 3 days,
Sunday long run, no race time. W = 12-21 → index **8 → cutback**.
- V_base: weeks 11-30, 12-07 and 12-14 (11-23 excluded) → 21000. T = 21000 × 75% = **15750**.
- n = 3. h = 1 (cutback). Index even, 10k → **tempo**. budget = min(3150, 6000) → main 3000 → session
  5500.
- Long = min(floor500(7087) = 7000, 11000, 18000) = **7000**. Units 31 − 14 − 11 = 6 → Thu 3000.
- **Expected:** Tue tempo 5500 ("1.5 km easy warm-up, 3.0 km at tempo effort, 1 km easy cool-down"), Thu
  easy 3000, Sun long 7000, other days rest; planned 15500; note R-PLAN-05; RPE only (no pace).

**EX-11 Normal progression plan.** H-A+ (history to 12-13). Profile: intermediate, 10k, 3 days, Sunday long
run, no race time. W = 12-14, index 7.
- V_base = 21000 (from 11-16, 11-30 and 12-07). Completed, base_weeks 3, no spike or pain → T = **23100**.
- h = 1, odd index, 10k → **intervals**. budget = min(4620, 5000) = 4620 → reps = 4 × 1000 → main 4000
  → session 6500.
- Long = min(floor500(10395) = 10000, spike cap 11000, 18000) = **10000**. Units 46 − 20 − 13 = 13 → Thu
  6500.
- R-SAFE-01: Sun 12-20 window [11-20, 12-19] → B 10000 → ok. R-SAFE-02: 23000 vs WB 21000 = 109.5% → ok.
- **Expected:** Tue intervals 6500 (4 × 1000 m, 120 s recoveries), Thu easy 6500, Sun long 10000; planned
  23000; quality 4000 / 23000 = 17%; mode `normal`.

**EX-12 Pace targets (Riegel).** The EX-11 runner adds a 10K in 3000 s (50:00), dated 2026-11-01. That is
within 180 days, so it is usable.
- P10 = 300.0 s/km; P5K = 3000 × 0.5^1.06 / 5 = 287.8; PHM = 3000 × 2.10975^1.06 / 21.0975 = 313.7;
  Pmarathon = 327.1 (predicted 3:50:01).
- **Expected:** easy and long **6:00–6:45 /km** (360–405); recovery 6:30–7:15 (390–435); tempo
  **5:15–5:25** (315–325, from 313.7 and 323.1); intervals **4:50–5:00** (290–300); half-marathon race
  pace 5:10–5:15 (310.6 → 310, 316.8 → 315).
- Variant: race time dated 2026-05-01 (more than 180 days before `as_of`) → every pace null, RPE only.
- Variant: race distance 1000 m → not usable → RPE only.

**EX-13 Beginner cold start.** No runs. Profile: beginner, general, 3 days, Sunday long run. `as_of`
12-14 (Mon), so **W = 12-21**.
- Mode `cold_start`, T = 6500, n = 3, h = 0 (0 active weeks, fewer than 6). Long = min(floor500(2925)
  = 2500, cold long 2500) = 2500. Units 13 − 5 = 8 → Tue 2000, Thu 2000.
- R-SAFE-01: Tue has no B → passes. Thu B = 2000 → ok. Sun 2500: B = 2000, inc 500 ≤ 500 → passes.
- **Expected:** Tue easy 2000, Thu easy 2000, Sun long 2500, others rest; RPE 3–4; pace null; purpose
  includes the run/walk sentence; note R-PLAN-11.
- Lock check: the same beginner with 5 active weeks → h = 0; with 6 → h may be 1.

**EX-14 Race taper (marathon).** Profile: advanced, marathon, race **2027-01-03 (Sun)**, 42195 m, 5 days,
Sunday long run. History: weeks 11-16, 11-23, 11-30 and 12-07, each Tue 10000, Wed 8000, Thu 10000,
Sat 6000, Sun 26000 (= 60000 a week). Anchor 11-16.
- Plan W = 12-14: weeks_to_race = 2 → **taper**, first taper week. V_peak = V_base(12-14) = mean(11-16,
  11-23, 11-30) = 60000 (12-07 is index 4 and excluded). T = 60000 × 80% = **48000**.
  - n = 5, h = 1 (taper) → tempo, budget min(9600, 8000) × 70% = 5600 → main 5500 → session 8000.
  - Long = min(floor500(48000 × 35%) = 16500, spike cap floor500(28600) = 28500, 32000) = **16500**.
  - Units 96 − 33 − 16 = 47 → Wed 8000, Thu 8000, Sat 7500.
  - **Expected:** Tue tempo 8000, Wed easy 8000, Thu easy 8000, Sat easy 7500, Sun long 16500, Mon and
    Fri rest; planned 48000; note R-PLAN-10.taper (weeks 2).
- Plan W = 12-28 (**race week**): T = 60000 × 45% = 27000 for non-race running. Pattern days are Tue
  12-29, Wed 12-30, Thu 12-31, Sat 01-02 and Sun 01-03. Sat is race − 1, so rest. Sun = **race 42195**.
  Units 54 → Tue 9000, Wed 9000, Thu 9000.
  - Race session check: B(01-03) is the longest non-race run in [12-04, 01-02], which is 26000 on 12-13
    → 162% → would be a warning but is exempt, so it shows **info R-SPIKE-07** (pct 63).
  - **Expected:** 3 easy runs of 9000, Fri and Sat rest, Sun race 42195 (RPE 8–10), no hard sessions,
    note R-PLAN-10.race_week.

**EX-15 Plan self-check clamps a long run.** History: week 11-09 is Tue 11-10 8000, Thu 11-12 8000,
**Sun 11-15 16000**. Weeks 11-16, 11-23, 11-30 and 12-07 are each Tue 8000, Thu 8000, Sun 9000
(= 25000). Anchor 11-09. Profile: intermediate, half, 3 days, Sunday long run. W = 12-14, index 6.
- V_base = mean(11-16, 11-23, 12-07) = 25000 (11-30 is index 4 and excluded). Completed → T = **27500**.
- h = 1, even index, half → **intervals**: budget min(5500, 5000) → 5 × 1000 → session 7500.
- Long (plan-time) = min(floor500(27500 × 50%) = 13500, spike cap from B_plan 16000 = 17500,
  22000) = 13500. Thu = 13 units = 6500.
- R-SAFE-01: Tue 12-15 7500, window [11-15, 12-14] includes 16000 → ok. Thu 12-17 6500, B = 9000 → ok.
  **Sun 12-20 13500**: window [11-20, 12-19] no longer contains 11-15, so B = 9000 → cap =
  floor500(max(9900, 9500)) = **9500** → clamp 13500 → 9500.
- **Expected:** Tue intervals 7500, Thu easy 6500, Sun long **9500** with info R-SAFE-01 (old 13500,
  new 9500, baseline 9000); target 27500, planned **23500**; the 4000 m removed is not moved.

### Data and severe pain examples

**EX-16 No-distance run, duplicate, same-day double.** H-A, then:
12-08 treadmill, distance null, 2400 s;
12-10 6000 m, 1980 s, easy, entered **twice** (identical);
12-13 6000 m / 1950 s and 6000 m / 2010 s (two runs, same day).
- 12-08 → **info R-DATA-01**. It is excluded from distances but counts as a logged run.
- 12-10 second copy → **info R-DATA-02** (ignored everywhere).
- 12-13 runs: not duplicates (durations differ). Each is compared separately with B = 10000 → no spike
  (they are not combined).
- Week 12-07 volume = 6000 + 6000 + 6000 = **18000**.

**EX-17 Severe pain (≥ 7) pauses the plan.** H-A, plus 12-08 5000, then **12-10 6000 pain 7 "right
knee"**. No further runs. Plan `as_of` 12-13, W = 12-14.
- 12-10 → **high R-PAIN-01.severe** plus the R-PAIN-05 text.
- Level C (≥ 7, in [12-07, 12-13]) → **all 7 days rest**, T = 0, mode `pain_pause`, note
  R-PAIN-03.pause.
- Next plan W = 12-21 (no runs in week 12-14): the trigger is now in [W − 14, W − 8] → **level B**.
  days_off = 12-21 − 12-10 − 1 = 10 → no gap. Index 8 → cutback. V_base: weeks 11-30 (21000) and 12-07
  (11000); 11-23 is excluded and 12-14 is zero → 16000. T = min(16000 × 75% = 12000, 16000 × 70% =
  11200) = **11200**. Long = min(floor500(5040) = 5000, pain cap 8000) = 5000 → Tue and Thu recovery
  3000 each → planned 11000, no hard sessions.

---

## 14. Evidence and sources

| Rule family | Basis | Source (year) |
|-------------|-------|---------------|
| R-SPIKE bands | Evidence | Frandsen et al., "How much running is too much?", *Br J Sports Med* 2025;59(17):1203, PMID 40623829 |
| R-SPIKE 500 m floor, race handling, declared baseline | Convention | n/a |
| R-WEEK 30% warning | Evidence | Nielsen et al., *J Orthop Sports Phys Ther* 2014 |
| R-WEEK 10% as soft note only | Evidence | Buist et al., *Am J Sports Med* 2008 (GRONORUN) |
| R-ACWR (info only) | Disputed evidence | Gabbett, *BJSM* 2016; Lolli et al., *BJSM* 2019; Impellizzeri et al., *IJSPP* 2020 |
| R-GAP fractions and ramp | Convention (derived from R-SPIKE) | n/a |
| R-PAIN thresholds and levels | Convention / clinical common sense | n/a |
| R-PLAN 80/20 | Evidence (observational) | Seiler & Kjerland, *Scand J Med Sci Sports* 2006; Stöggl & Sperlich, *Front Physiol* 2014 |
| R-PLAN pace (Riegel 1.06) | Evidence (empirical model) | Riegel, *American Scientist* 1981 |
| R-PLAN taper | Evidence | Bosquet et al., *Med Sci Sports Exerc* 2007 (meta-analysis) |
| R-PLAN volume step, cutback 4th week, long share, cold start, beginner lock, hard caps | Convention | n/a |
| Session-RPE (future) | Evidence | Foster et al., *J Strength Cond Res* 2001 |

All thresholds are population averages (R-SAFE-04).

---

## 15. Open items (rules work with the defaults below; none blocks Phase 1)

1. **Race session exemption (R-SAFE-01).** A marathon race is almost always longer than 130% of the
   longest training run, so a strict "never schedule a flagged session" would forbid race day. Default:
   runner-entered races are exempt and shown as `info`. Needs conductor/owner acknowledgement.
2. **Data model additions** (for Keystone and Atlas): `RunnerProfile.recent_race_date`;
   `declared_longest_run_m`, `declared_weekly_m` and `declared_on` (optional onboarding questions:
   "longest run in the last month" and "typical week"); `Run.created_at` for same-day ordering;
   `PlanWeek.planned_volume_m`. Without `recent_race_date`, the engine uses any entered race time; the UI
   should then prompt for an update every 12 weeks.
3. **First-use timing (Atlas).** The plan targets the next Monday strictly after `as_of`, so a new user on
   a Tuesday waits up to 6 days. Should v1 offer a partial current-week plan? Default: no.
4. **Miles users.** Internal rounding is 0.5 km. Should mi users get 0.5 mi rounding? Default: no; display
   the converted value with one decimal.
5. **Experience-level definitions (Atlas).** Suggested onboarding help text: beginner = running less than
   6 months or under about 10 km a week; intermediate = regular running for 6+ months; advanced = 40+ km a
   week or racing regularly.
6. **Red-flag symptom capture.** v1 relies on static escalation text. A "symptoms" checkbox on the log form
   (chest pain, dizziness …) would let the app show R-PAIN-05 at the right moment.
