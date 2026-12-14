# Product Spec: Running Coach App (v1, local-first PWA)

Owner of this file: **Atlas** (product lead). Others read it; please do not edit it. Send changes
through the conductor.
Status: phase 0 draft, 2026-12-14. Built from `docs/RESEARCH.md` (F1–F7) and the defaults adopted
in `docs/handoffs/OPEN_QUESTIONS.md`.

One line: **log your runs, get next week's training, and get warned before a run jumps too far.**

---

## Questions for the owner

None of these block the build. Each has a default in **bold** that we will use until the owner says
otherwise.

1. **Streaks.** Should a streak count days or weeks in a row? Daily streaks reward skipping rest
   days, which works against the plan. Default: **weeks in a row with at least one logged run.**
2. **Importing a backup.** Should importing a JSON backup replace everything on the device or merge
   with it? Default: **replace, after a confirmation step.** Merging needs duplicate detection, which
   is Relay's job in phase 5.
3. **Plan timing.** Someone who signs up mid-week gets no plan until the following Monday. Do we
   also want a "rest of this week" plan? Default: **no. v1 plans the next Monday–Sunday week only.**
   Until then the runner can log runs and see flags.
4. **Losing browser data.** With no accounts, data lives only in this browser. Clearing site data,
   or the browser evicting it, wipes it. Is it enough to ask for persistent storage, explain the
   risk and offer export? Default: **yes. No cloud backup in v1.**
5. **ACWR.** The research says to show the acute:chronic ratio as information only. Default:
   **leave it out of the v1 UI.** It is disputed and adds noise for beginners. The engine may still
   compute it.
6. **Thresholds runners can change.** The research suggests letting advanced runners adjust the
   spike thresholds. Default: **out of scope for v1.** Thresholds are fixed, from COACHING_RULES.md.

---

## 1. Personas

| ID | Persona | Who they are | What they need from v1 |
|----|---------|--------------|------------------------|
| P1 | **Bea, beginner** | Started running in the last few months. Runs 2–3 times a week, 3–6 km. Has no race time and does not know her paces. | Logging that takes seconds, a plan she can follow by feel (effort, not pace), no hard sessions yet, and a gentle "that's a big jump" warning. |
| P2 | **Raj, race-goal runner** | Runs 4–5 times a week and has a 10K or half marathon on the calendar, plus a recent race time. | A weekly plan with paces from his race time, a long run on his chosen day, cutback weeks, a taper before race day, and a warning when his long run grows too fast. |
| P3 | **Mo, returning after a break** | Used to run regularly. Has had 3+ weeks off (illness, injury, life). Still thinks in their old distances. | To be told plainly that their baseline has dropped, a rebuild plan that starts lower, and a warning before a "just like old times" long run. Pain must stop progression. |

---

## 2. MVP scope (v1)

v1 covers F1–F7 from RESEARCH.md, adapted to local-first: no accounts and no server. Everything is
stored in the browser on the runner's device and deployed as a static PWA on Netlify.

| Feature | v1 scope |
|---------|----------|
| F1 Run logging | Manual entry only. Pace is calculated. Optional RPE, HR and notes. Pain flag with location, severity and red-flag symptoms. Runs can be edited and deleted. |
| F2 History & dashboard | This week's totals, the longest run in the last 30 days, a 12-week chart, a weekly streak, a history list and a run detail view. |
| F3 Spike detector | Single-session spike, checked before saving (live preview) and after saving. Weekly progression flag. Back-after-a-break detection. Every flag has a reason a person can read. |
| F4 Next-week plan | A rules-based 7-day plan for the next Monday–Sunday week, saved on the device. It never suggests a run it would flag itself. Includes cutback weeks, a taper for runners with a race date, a return-to-run rebuild, and a plan for runners with no history. |
| F5 Runner profile | Onboarding plus editing in Settings. Units are km by default with a mi option. |
| F6 Safety layer | A disclaimer the runner must acknowledge. Pain overrides progression. Escalation text for red-flag symptoms. A note that the rules come from population averages. |
| F7 Data (local-first) | Data stays on the device. Export as JSON and CSV. Import a JSON backup. Delete all data. **No accounts.** |
| X1 Platform | An installable PWA that works offline. Mobile-first. |

### Out of scope for v1 (explicit)

- Accounts, sign-up, login, passwords, and any server-side storage of runner data.
- Cloud sync or multi-device sync (a later phase, possibly with Supabase).
- GPX, FIT and TCX file import, Strava sync, and Apple Health / Google Health Connect (phase 5 and later).
- Notifications and reminders: no push, email or SMS.
- Plan explanations written by AI. No LLM in the product at all.
- A coach view with several athletes, and any social or sharing features.
- Spike thresholds the runner can adjust (see question 6). ACWR in the UI (see question 5).
- A plan for the rest of the current week (see question 3).
- Merging an imported backup into existing data (see question 2).
- Analytics, tracking pixels, or third-party scripts that could see runner data.
- Native apps.

---

## 3. Screens

| Screen | Purpose | Stories shown here |
|--------|---------|--------------------|
| **Onboarding** | First-run flow: disclaimer, profile, units, privacy note | F5.1, F5.3, F6.1, F7.1 |
| **Log run** | Add or edit a run, with a live spike preview | F1.1–F1.4, F3.2, F6.3 |
| **Dashboard** (home) | This week, longest run in 30 days, 12-week chart, streak, active flags | F2.1–F2.3, F3.1, F3.3, F3.4, F6.2 |
| **Next week plan** | The 7-day plan, plus this week's saved plan shown read-only | F4.1–F4.7, F6.2 |
| **History / run detail** | List of runs, and one run's full details with its flags | F1.4, F2.4, F3.1, F6.3 |
| **Settings** | Edit profile, units, export, import, delete all data | F5.2, F5.3, F7.1–F7.4 |
| **About / disclaimer** | Full disclaimer, what the flags mean, privacy statement, engine version | F6.1, F7.1 |

---

## 4. Coaching rule references

Every number (thresholds, percentages, gap lengths, severity bands, paces) comes from
**COACHING_RULES.md**, which Coach Marlowe owns. This spec uses the rule IDs below. They are the IDs
we expect Marlowe to use. If Marlowe's file uses different IDs, his file wins and Atlas will update
this table. No story here contains a coaching number.

| Rule ID (expected) | What it covers |
|--------------------|----------------|
| R-SPIKE-01 | Single-session spike against the longest run in the previous 30 days, with severity bands |
| R-SPIKE-02 | Weekly progression against the average of recent weeks (warning and soft note) |
| R-SPIKE-03 | Back after a break: the gap length that counts as a break, and its effect on the baseline |
| R-PLAN-01 | Weekly volume target: start from the recent average, and when an increase is allowed and how big |
| R-PLAN-02 | Cutback weeks: how often and how big |
| R-PLAN-03 | Long-run cap (share of the week, and relative to the longest run in 30 days) |
| R-PLAN-04 | Intensity split, and how long beginners go without hard sessions |
| R-PLAN-05 | Spacing of hard days and the minimum number of rest days |
| R-PLAN-06 | Pace targets from a recent race time, and the RPE fallback |
| R-PLAN-07 | Taper before a race date |
| R-PLAN-08 | Return-to-run rebuild after a break or pain |
| R-PLAN-09 | Missed sessions are not made up |
| R-PLAN-10 | Cold start: a plan when there is little or no history |
| R-SAFE-01 | Pain overrides progression (severity threshold, consecutive runs) |
| R-SAFE-02 | Red-flag symptoms list and the escalation wording |
| R-SAFE-03 | Disclaimer wording |

Conventions used in every story:
- A **week** runs Monday 00:00 to Sunday 23:59 in the device's local timezone.
- Distances are stored in metres and durations in seconds. They are shown in the runner's chosen unit.
- The **plan week** is the next Monday–Sunday after today. If today is Monday, the plan week is the
  week after this one.

---

## 5. User stories and acceptance criteria

Format: each story has an ID, a short statement, the screen where the runner sees the result, and
Given/When/Then criteria a tester can check without asking anyone.

### F1. Run logging

**F1.1 Log a run with the basics.** As a runner, I want to record a run quickly so my history is
complete. *Shown on: Log run (form), then Dashboard and History.*
- Given I am on Log run, when I enter a date, distance, duration (h:mm:ss or mm:ss) and type (easy,
  long, tempo, interval, race, other) and tap Save, then the run is saved and appears at the top of
  History, and Dashboard totals include it.
- Given I have entered a distance and a duration, when I look at the form before saving, then the
  pace is shown (min/km or min/mi, matching my unit setting) and there is no pace input field.
- Given the distance is empty or not greater than 0, or the duration is empty or 0, or the date is
  after today, when I tap Save, then the run is not saved and an inline message names the field that
  is wrong.
- Given the date field, when I open Log run, then it defaults to today.

**F1.2 Add effort, heart rate and notes.** As a runner, I want to record how the run felt.
*Shown on: Log run, Run detail.*
- Given I am logging a run, when I leave RPE, average HR and notes empty, then the run still saves.
- Given I choose RPE, when I look at the control, then it offers whole numbers 1 to 10, each with a
  short label (for example, 1 = "very easy", 10 = "max effort").
- Given I saved RPE, HR and notes, when I open the run detail, then all three are shown exactly as
  I entered them.

**F1.3 Report pain or symptoms.** As a runner, I want to say when something hurt, so the app
stops pushing me. *Shown on: Log run, Run detail, Dashboard (via F6.2).*
- Given I am logging a run, when I switch on "Something hurt", then I must choose a location (from a
  fixed list, including "other") and a severity from 0 to 10 before I can save.
- Given "Something hurt" is off, when I save, then the run has no pain score (stored as empty, not 0).
- Given the Log run form, when I open the "Other symptoms" section, then I can tick any symptom from
  the red-flag list in R-SAFE-02 (per COACHING_RULES.md).
- Given a run with pain saved, when I open its detail, then the location and severity are shown.

**F1.4 Edit or delete a run.** As a runner, I want to fix mistakes. *Shown on: Run detail, Log run (edit mode).*
- Given a saved run, when I tap Edit, change the distance and save, then History, Dashboard totals,
  chart and flags all reflect the new value.
- Given a saved run, when I tap Delete and confirm, then the run is removed everywhere. Given I tap
  Delete and cancel, then nothing changes.

### F2. History and dashboard

**F2.1 See this week at a glance.** As a runner, I want to know where I stand this week.
*Shown on: Dashboard.*
- Given runs logged this week (Monday–Sunday, local time), when I open Dashboard, then I see total
  distance, total time and number of runs for this week.
- Given runs in the last 30 days, when I open Dashboard, then I see "Longest run in last 30 days"
  with its distance and date. Given no runs in the last 30 days, then it reads "No runs in the last
  30 days".

**F2.2 See the trend over 12 weeks.** *Shown on: Dashboard (chart).*
- Given any history, when I open Dashboard, then a bar chart shows weekly distance for the current
  week and the 11 weeks before it. Weeks with no runs show as 0, and the current week is visibly
  marked as in progress.
- Given I switch units to mi, then the chart axis and values are in miles.
- Given a screen reader, when it reaches the chart, then it can read a text summary (or table) of
  the 12 weekly totals.

**F2.3 Weekly streak.** *Shown on: Dashboard.* (Default from question 1.)
- Given I logged at least one run in each of the last N complete weeks, when I open Dashboard, then
  the streak reads "N weeks in a row". The current week adds to the count once it contains a run.
- Given I logged no runs last week and none yet this week, then the streak shows 0.

**F2.4 History list and run detail.** *Shown on: History, Run detail.*
- Given saved runs, when I open History, then runs are listed newest first, each showing the date,
  type, distance, duration and pace, plus a marker if the run has a flag or pain.
- Given I tap a run, then Run detail shows every field from F1.1–F1.3 and every flag on that run,
  with its message.

### F3. Spike detector

**F3.1 Flag a spike after saving.** As a runner, I want to know when a run was a big jump.
*Shown on: a confirmation after saving on Log run, then Run detail and Dashboard (flags card).*
- Given my previous 30 days include runs, when I save a run longer than the R-SPIKE-01 threshold
  (per COACHING_RULES.md), then a flag is created with the severity band from R-SPIKE-01 (caution,
  warning or high).
- Given a flag was created, when it is shown, then the message names this run's distance, the
  longest run in the previous 30 days with its distance, and the percentage difference, in the
  runner's units. Example form: "Today's 16 km is 45% longer than your longest run in the last 30
  days (11 km)."
- Given any flag is shown, then it includes the line "Based on research averages; your body may
  differ." with a link to About.
- Given a run at or below the threshold, when I save it, then no session-spike flag is created.
- Given the run is edited or deleted (F1.4), then its flags are recalculated or removed.

**F3.2 Warn before I save a big run.** As a runner, I want a warning while I am still deciding.
*Shown on: Log run (inline, under the distance field).*
- Given I type a distance on Log run, when that distance would trigger R-SPIKE-01, then an inline
  warning with the same severity and message as F3.1 appears before I tap Save, and disappears if I
  lower the distance below the threshold.
- Given the warning is shown, when I tap Save, then the run still saves. The warning informs; it
  never blocks.

**F3.3 Weekly progression flag.** *Shown on: Dashboard (flags card).*
- Given this week's distance so far exceeds the R-SPIKE-02 warning threshold relative to recent weeks
  (per COACHING_RULES.md), when I open Dashboard, then a warning names this week's total, the recent
  average and the percentage difference.
- Given it exceeds only the R-SPIKE-02 soft-note level, then a soft note (visually lighter than a
  warning) is shown instead.
- Given fewer weeks of history than R-SPIKE-02 needs, then no weekly flag is shown, and no error either.

**F3.4 Back after a break.** As Mo, I want the app to notice I have been away. *Shown on: Dashboard
(banner), Next week plan (header note).*
- Given my most recent run before today is older than the R-SPIKE-03 gap (per COACHING_RULES.md),
  when I log a run or open Dashboard, then a banner says I am returning after a break of N days and
  that my baseline has dropped.
- Given that state, when I open Next week plan, then the header says the plan is a rebuild after a
  break (see F4.7).

### F4. Next-week plan

**F4.1 See a 7-day plan.** As a runner, I want to know what to do each day next week.
*Shown on: Next week plan.*
- Given a completed profile, when I open Next week plan, then I see 7 rows, Monday to Sunday of the
  plan week. Each row shows a session type (or "Rest"), a distance or duration, a target pace or RPE,
  and a one-line purpose (for example, "aerobic base").
- Given my profile says D days per week, then the plan has at most D run days and at least the
  number of rest days required by R-PLAN-05.
- Given a preferred long-run day, when the plan includes a long run, then it falls on that day.
- Given the plan is shown, then the header shows the week's target total distance, the phase (base,
  build, cutback, taper, return) and the engine version.
- Given I open the plan the first time for a plan week, then it is saved on the device. Given I tap
  "Regenerate" before that week starts, then it is rebuilt from current data. Once the week has
  started, the saved plan appears read-only under "This week".

**F4.2 Sensible weekly volume.** *Shown on: Next week plan (header target and session sizes).*
- Given recent history, when the plan is built, then the target volume follows R-PLAN-01 (starting
  from the recent average, not just last week) and increases only under the conditions in R-PLAN-01.
- Given the cycle position calls for a cutback per R-PLAN-02, then the phase reads "cutback" and the
  target is reduced as R-PLAN-02 says.
- Given I missed sessions in this week's saved plan, then next week's target does not add the missed
  distance (R-PLAN-09).

**F4.3 The plan never trips its own alarm.** *Shown on: Next week plan.* (Safety invariant.)
- Given any history and profile, when a plan is generated, then running F3's checks (R-SPIKE-01,
  R-SPIKE-02) on each planned session produces no flag. Testers check this against every worked
  example in COACHING_RULES.md.
- Given a long run is planned, then its distance respects both caps in R-PLAN-03.

**F4.4 Easy most of the time; hard days spaced out.** *Shown on: Next week plan.*
- Given any plan, then the split between easy and hard sessions follows R-PLAN-04, and no two hard
  sessions (tempo or interval) fall on consecutive days (R-PLAN-05).
- Given experience level "beginner" within the R-PLAN-04 beginner window, then the plan contains no
  tempo or interval sessions.

**F4.5 Targets I can use.** *Shown on: Next week plan (each session row).*
- Given my profile has a recent race distance and time, then each session shows a target pace range
  derived as R-PLAN-06 says, in my units.
- Given there is no race time, then each session shows a target RPE (with its label from F1.2)
  instead of a pace, and the header says "Add a recent race time in Settings for pace targets".

**F4.6 Taper before race day.** As Raj, I want to arrive at the start line fresh. *Shown on: Next week plan.*
- Given a race date that falls in the taper window of R-PLAN-07, then the phase reads "taper" and
  volume and intensity follow R-PLAN-07.
- Given the race date falls inside the plan week, then that day shows "Race day" and the days before
  it follow R-PLAN-07.
- Given the race date is in the past, then the plan ignores it and the header suggests updating the
  goal in Settings.

**F4.7 Plans for new and returning runners.** As Bea or Mo. *Shown on: Next week plan.*
- Given little or no logged history, then the plan follows R-PLAN-10, and the header says it is a
  starter plan built from my profile.
- Given the back-after-a-break state (F3.4) or a pain-triggered return, then the plan follows
  R-PLAN-08 and the phase reads "return".

### F5. Runner profile

**F5.1 Onboarding.** *Shown on: Onboarding (first launch only).*
- Given a first launch with no data, when the app opens, then Onboarding starts and the other screens
  stay unreachable until it is completed.
- Given Onboarding, then it asks for: experience level (beginner / intermediate / experienced), goal
  (general fitness, 5K, 10K, half, marathon), optional race date, days per week available, preferred
  long-run day, optional recent race (distance and time), and units.
- Given I finish Onboarding, then I land on Dashboard and the profile is saved on the device.
- Given I enter a race date in the past, then I see an inline error and cannot continue until I fix
  or clear it.

**F5.2 Edit my profile.** *Shown on: Settings.*
- Given a saved profile, when I change any field from F5.1 in Settings and save, then the next
  regenerated (or first-viewed) plan uses the new values. Already started weeks are not changed.

**F5.3 Kilometres or miles.** *Shown on: Onboarding, Settings, and every screen with a distance or pace.*
- Given a new install, then units default to km.
- Given I switch to mi, then every distance and pace in the app (Dashboard, chart, History, plan,
  flag messages, Log run inputs) is shown in miles and min/mi. Stored values (metres and seconds) do
  not change.
- Given I log 5.00 mi and switch back to km, then the run shows 8.05 km.

### F6. Safety layer (never cut from MVP)

**F6.1 Disclaimer.** *Shown on: Onboarding (first step), About, footer of Next week plan.*
- Given first launch, when Onboarding starts, then the first step shows the R-SAFE-03 disclaimer
  text (per COACHING_RULES.md), and I cannot continue until I tick "I understand".
- Given any time later, when I open About, then the full disclaimer is shown.
- Given Next week plan, then a one-line footer says the plan is not medical advice, with a link to About.

**F6.2 Pain overrides progression.** *Shown on: Dashboard (banner), Next week plan (header).*
- Given a logged run meets the R-SAFE-01 pain condition (per COACHING_RULES.md), when the next plan
  is generated, then its target volume is not higher than the R-SAFE-01 / R-PLAN-08 limit, and it
  contains no session that progresses distance or intensity.
- Given that state, when I open Dashboard or Next week plan, then a banner explains that the plan is
  held back because I reported pain, and suggests seeing a professional if it persists.
- Given the pain condition no longer holds as R-SAFE-01 defines it, then the banner disappears and
  the next plan follows the normal rules.

**F6.3 Red-flag escalation.** *Shown on: Log run (right after saving), Run detail.*
- Given I tick any red-flag symptom from R-SAFE-02, when I save, then a prominent message with the
  R-SAFE-02 escalation wording appears and stays until I dismiss it. It is also shown on that run's
  detail.
- Given that message, then it is never phrased as a diagnosis, and it tells me to seek medical help
  as R-SAFE-02 says.

### F7. Data, local-first (no accounts)

**F7.1 My data stays on my device.** *Shown on: Onboarding (privacy note), About, Settings.*
- Given normal use (logging, viewing, planning, export, import, delete), when a tester watches the
  browser network panel, then no request carries runner data. The only requests are for the app's
  own static files.
- Given first launch, then Onboarding shows a privacy note saying that data is stored only in this
  browser, is never sent to a server, is lost if browser data is cleared, and should be exported
  regularly as a backup.
- Given the browser supports it, then the app asks for persistent storage, and Settings shows
  whether it was granted.
- Given the deployed site, then it loads no analytics or third-party scripts.

**F7.2 Export my data.** *Shown on: Settings.*
- Given saved data, when I tap "Export backup (JSON)", then a file downloads containing the profile,
  all runs, saved plans and flags, plus a format version and export date.
- Given saved runs, when I tap "Export runs (CSV)", then a CSV downloads with one row per run and a
  header row: date, type, distance (in my units), duration, pace, RPE, HR, pain score, pain location,
  notes. It opens correctly in a spreadsheet, including notes that contain commas or line breaks.

**F7.3 Import a backup.** *Shown on: Settings.* (Default from question 2.)
- Given a JSON file exported by F7.2, when I choose "Import backup" and confirm the warning "This
  replaces all data on this device", then all existing data is replaced, and Dashboard, History and
  the plan match the backup.
- Given a file that is not a valid backup (wrong format, unknown version, or corrupt), then nothing
  is changed and an error message says why.
- Given I cancel at the warning, then nothing changes.

**F7.4 Delete all data.** *Shown on: Settings.*
- Given saved data, when I tap "Delete all data", then I must confirm in a second step (type DELETE
  or an equivalent deliberate action).
- Given I confirm, then the profile, runs, plans, flags and settings are removed from browser
  storage, and the app returns to Onboarding as on a first launch.
- Given I cancel, then nothing changes.

### X1. Platform

**X1.1 Install and use offline.** *Shown on: the browser install prompt, and every screen.*
- Given a supported mobile browser, when I visit the deployed site, then it can be installed to the
  home screen (valid manifest, icons, service worker).
- Given the app was loaded once, when the device is offline, then I can open the app, log a run, see
  Dashboard and History, and view or generate the plan.
- Given a phone-sized screen (360 px wide), then every screen works with one hand, with no
  horizontal scrolling.

---

## 6. Phase roadmap

| Phase | Product content |
|-------|-----------------|
| 0 Kickoff | This spec plus COACHING_RULES.md. Owner questions surfaced. |
| 1 Design | Keystone designs local storage (IndexedDB), the engine contract and a static Netlify deploy, against these stories. |
| 2 Engine | F3.x and F4.x logic, F6.2, and the engine side of F2.x metrics. |
| 3 App | All screens. F1, F2, F5, F6.1, F6.3, F7, X1. |
| 4 Verify | Sentinel QA, Marlowe review, Atlas acceptance against section 5. |
| 5 Integrations | GPX/FIT import (Relay). Strava follows only once accounts or sync exist. |
| Later | Accounts and cloud sync, notifications, AI plan explanations, adjustable thresholds, native app, coach view. |

Story count: 30 (F1: 4, F2: 4, F3: 4, F4: 7, F5: 3, F6: 3, F7: 4, X1: 1).
