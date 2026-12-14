// Coaching engine: pure, deterministic functions. No storage, clock or randomness.
// Rules follow docs/RESEARCH.md §2–3. Thresholds live in RULES.

export type RunType = 'easy' | 'long' | 'tempo' | 'intervals' | 'race' | 'other';
export type Severity = 'info' | 'caution' | 'warning' | 'high';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type Goal = 'fitness' | '5k' | '10k' | 'half' | 'marathon';

export interface Run {
  id: string;
  date: string; // YYYY-MM-DD, runner's local date
  distanceM: number;
  durationS: number;
  type: RunType;
  rpe?: number; // 1-10
  pain?: number; // 0-10
  notes?: string;
}

export interface Profile {
  experience: Experience;
  goal: Goal;
  raceDate?: string;
  daysPerWeek: number; // 3-6
  longRunDay: number; // 0 = Monday … 6 = Sunday
  units: 'km' | 'mi';
  recentRaceDistM?: number;
  recentRaceTimeS?: number;
}

export interface Flag {
  ruleId: string;
  severity: Severity;
  message: string;
}

export type SessionType = 'rest' | 'easy' | 'long' | 'tempo' | 'intervals' | 'race';

export interface PlannedSession {
  date: string;
  type: SessionType;
  distanceM: number;
  target: string; // pace range or effort
  purpose: string;
}

export interface PlanWeek {
  weekStart: string;
  targetVolumeM: number;
  phase: 'base' | 'build' | 'cutback' | 'taper' | 'return' | 'recovery';
  sessions: PlannedSession[];
  notes: string[];
}

export const RULES = {
  spikeWindowDays: 30,
  spikeCaution: 1.1, // Frandsen et al. BJSM 2025
  spikeWarning: 1.3,
  spikeHigh: 2.0,
  weeklyNote: 1.1,
  weeklyWarning: 1.3, // Nielsen et al. JOSPT 2014
  gapDays: 14,
  painThreshold: 4,
  weeklyIncrease: 1.08,
  cutbackEvery: 4,
  cutbackFactor: 0.75,
  longRunShare: 0.3,
  longRunShareMarathon: 0.35,
  qualityShareMax: 0.2,
  beginnerNoHardWeeks: 6,
  taperDays: 21,
  coldStartWeeklyM: { beginner: 10000, intermediate: 25000, advanced: 40000 } as Record<Experience, number>,
  coldStartLongestM: { beginner: 4000, intermediate: 10000, advanced: 16000 } as Record<Experience, number>,
  riegelExponent: 1.06,
};

export const DISCLAIMER =
  'Stride Coach gives general training suggestions, not medical advice. Thresholds come from population studies and may not fit you. ' +
  'Stop and see a qualified health professional for chest pain, fainting, unusual shortness of breath, or pain that persists or gets worse.';

// ---------- dates ----------
export function toDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(s: string, n: number): string {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
}
/** Monday of the week containing the date. */
export function mondayOf(s: string): string {
  const dow = (toDate(s).getUTCDay() + 6) % 7;
  return addDays(s, -dow);
}

// ---------- metrics ----------
export function sumDistance(runs: Run[]): number {
  return runs.reduce((a, r) => a + r.distanceM, 0);
}
export function runsBetween(runs: Run[], fromIncl: string, toExcl: string): Run[] {
  return runs.filter((r) => r.date >= fromIncl && r.date < toExcl);
}
/** Longest single run in the 30 days before `date` (the date itself excluded). */
export function longestBefore(runs: Run[], date: string, days = RULES.spikeWindowDays): number {
  return runsBetween(runs, addDays(date, -days), date).reduce((m, r) => Math.max(m, r.distanceM), 0);
}
export function weekTotal(runs: Run[], weekStart: string): number {
  return sumDistance(runsBetween(runs, weekStart, addDays(weekStart, 7)));
}
/** Totals of the n complete weeks before weekStart, most recent first. */
export function previousWeekTotals(runs: Run[], weekStart: string, n: number): number[] {
  return Array.from({ length: n }, (_, i) => weekTotal(runs, addDays(weekStart, -7 * (i + 1))));
}
export function lastRunBefore(runs: Run[], date: string): Run | undefined {
  return runs.filter((r) => r.date < date).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
}

const km = (m: number) => (m / 1000).toFixed(1);
const pct = (x: number) => Math.round((x - 1) * 100);

// ---------- flags ----------
/** Flags for a run (logged or about to be logged), judged against the history before it. */
export function detectFlags(history: Run[], candidate: Pick<Run, 'date' | 'distanceM'> & { pain?: number; id?: string }): Flag[] {
  const flags: Flag[] = [];
  const others = history.filter((r) => r.id !== candidate.id);

  // R-SPIKE: single session vs longest run in previous 30 days
  const longest = longestBefore(others, candidate.date);
  if (candidate.distanceM > 0 && longest > 0) {
    const ratio = candidate.distanceM / longest;
    if (ratio > RULES.spikeCaution) {
      const severity: Severity = ratio > RULES.spikeHigh ? 'high' : ratio > RULES.spikeWarning ? 'warning' : 'caution';
      flags.push({
        ruleId: 'R-SPIKE-01',
        severity,
        message: `This ${km(candidate.distanceM)} km run is ${pct(ratio)}% longer than your longest run in the last 30 days (${km(longest)} km). Single runs more than 10% longer than that are linked to a higher overuse-injury rate.`,
      });
    }
  }

  // R-GAP: return after a break
  const last = lastRunBefore(others, candidate.date);
  if (last && daysBetween(last.date, candidate.date) >= RULES.gapDays) {
    flags.push({
      ruleId: 'R-GAP-01',
      severity: 'info',
      message: `Welcome back: it has been ${daysBetween(last.date, candidate.date)} days since your last run. Build back gradually from shorter runs.`,
    });
  }

  // R-WEEK: weekly progression vs average of previous 3 complete weeks
  const ws = mondayOf(candidate.date);
  const prev = previousWeekTotals(others, ws, 3);
  const weeksWithRuns = prev.filter((t) => t > 0).length;
  if (weeksWithRuns >= 2) {
    const avg = prev.reduce((a, b) => a + b, 0) / 3;
    const thisWeek = weekTotal(others, ws) + candidate.distanceM;
    const ratio = avg > 0 ? thisWeek / avg : 0;
    if (ratio > RULES.weeklyWarning) {
      flags.push({
        ruleId: 'R-WEEK-01',
        severity: 'warning',
        message: `This week would reach ${km(thisWeek)} km, ${pct(ratio)}% above your recent weekly average (${km(avg)} km). Jumps of more than 30% are linked to more injuries.`,
      });
    } else if (ratio > RULES.weeklyNote) {
      flags.push({
        ruleId: 'R-WEEK-02',
        severity: 'info',
        message: `This week would be ${pct(ratio)}% above your recent weekly average. That's fine occasionally; keep the next week steady.`,
      });
    }
  }

  // R-PAIN: pain overrides progression
  if ((candidate.pain ?? 0) >= RULES.painThreshold) {
    flags.push({
      ruleId: 'R-PAIN-01',
      severity: 'warning',
      message: `You reported pain of ${candidate.pain}/10. Next week's plan will not increase your training. If pain persists, worsens or changes how you run, see a health professional.`,
    });
  }
  return flags;
}

export function hasRecentPain(runs: Run[], weekStart: string): boolean {
  const recent = runsBetween(runs, addDays(weekStart, -7), weekStart).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (recent.some((r) => (r.pain ?? 0) >= RULES.painThreshold)) return true;
  for (let i = 1; i < recent.length; i++) if ((recent[i].pain ?? 0) > 0 && (recent[i - 1].pain ?? 0) > 0) return true;
  return false;
}

// ---------- paces ----------
/** Riegel prediction of time over distance d2 from a performance (d1, t1). */
export function riegel(d1: number, t1: number, d2: number): number {
  return t1 * Math.pow(d2 / d1, RULES.riegelExponent);
}
export function formatPace(secPerKm: number, units: 'km' | 'mi'): string {
  const s = units === 'mi' ? secPerKm * 1.609344 : secPerKm;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
function target(type: SessionType, p: Profile): string {
  const rpe: Record<SessionType, string> = {
    rest: '',
    easy: 'Easy, conversational (RPE 3–4)',
    long: 'Easy, steady (RPE 4–5)',
    tempo: 'Comfortably hard (RPE 6–7)',
    intervals: 'Hard repeats, easy jog between (RPE 8)',
    race: 'Race effort',
  };
  if (type === 'rest' || !p.recentRaceDistM || !p.recentRaceTimeS) return rpe[type];
  const p5 = riegel(p.recentRaceDistM, p.recentRaceTimeS, 5000) / 5; // sec per km at 5K pace
  const ranges: Record<SessionType, [number, number]> = {
    rest: [0, 0], easy: [1.25, 1.4], long: [1.25, 1.35], tempo: [1.08, 1.12], intervals: [0.98, 1.02], race: [1, 1],
  };
  const [a, b] = ranges[type];
  const u = p.units === 'mi' ? '/mi' : '/km';
  return `${formatPace(p5 * a, p.units)}–${formatPace(p5 * b, p.units)} ${u} · ${rpe[type]}`;
}

// ---------- plan ----------
const round500 = (m: number) => Math.max(0, Math.round(m / 500) * 500);

/** Consecutive complete weeks with at least one run, ending the week before weekStart. */
export function consecutiveTrainingWeeks(runs: Run[], weekStart: string): number {
  let n = 0;
  while (n < 104 && weekTotal(runs, addDays(weekStart, -7 * (n + 1))) > 0) n++;
  return n;
}

function pickRunDays(count: number, longDay: number): number[] {
  const prefs: Record<number, number[]> = {
    3: [1, 3],
    4: [1, 3, 4],
    5: [0, 1, 3, 4],
    6: [0, 1, 2, 3, 4],
  };
  // offsets relative to the long-run day, wrapped; spread days apart where possible
  const base = prefs[Math.min(6, Math.max(3, count))];
  const days = new Set<number>([longDay]);
  for (const off of base) days.add((longDay + off + 1) % 7);
  return [...days].slice(0, count).sort((a, b) => a - b);
}

/**
 * Plan the 7 days starting weekStart (a Monday). `asOf` is today's date: history is measured up to it,
 * and when the current week is still in progress, its runs count as the most recent week.
 */
export function generateWeek(runs: Run[], profile: Profile, weekStart: string, asOf?: string): PlanWeek {
  const notes: string[] = [];
  const today = asOf && asOf < weekStart ? asOf : addDays(weekStart, -1);
  const ref = addDays(mondayOf(today), 7); // the Monday after the most recent (possibly partial) week
  const firstRun = [...runs].sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  // only weeks since the runner started logging count towards the average
  const curMon = mondayOf(today);
  const weekDone = addDays(curMon, 6) === today; // today is Sunday: the current week is complete
  let prev = previousWeekTotals(runs, weekDone ? ref : curMon, 3)
    .filter((_, i) => firstRun && addDays(weekDone ? ref : curMon, -7 * i) > firstRun.date);
  if (!weekDone) {
    // a partial current week only counts once it already exceeds the last complete week
    const partial = weekTotal(runs, curMon);
    if (partial > (prev[0] ?? 0)) prev = [partial, ...prev].slice(0, 3);
  }
  const lastWeek = prev[0] ?? 0;
  const hasHistory = prev.some((t) => t > 0);
  const avg3 = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
  const longest30 = longestBefore(runs, weekStart);
  const trainedWeeks = consecutiveTrainingWeeks(runs, ref);
  const lastRun = lastRunBefore(runs, addDays(today, 1));
  const gap = lastRun ? daysBetween(lastRun.date, weekStart) : Infinity;
  const pain = hasRecentPain(runs, addDays(today, 1));

  let phase: PlanWeek['phase'] = 'build';
  let volume: number;
  let allowHard = true;

  if (!hasHistory || !lastRun) {
    volume = RULES.coldStartWeeklyM[profile.experience];
    phase = lastRun ? 'return' : 'base';
    if (lastRun) notes.push(`It's been ${gap} days since your last run, so this week restarts gently.`);
    else notes.push('Starter week based on your experience level. Log your runs and the plan will adapt.');
    allowHard = false;
  } else {
    volume = Math.max(avg3, lastWeek * 0.9);
    if (gap >= RULES.gapDays) {
      phase = 'return';
      // rebuild from the pre-break level (weeks with runs, up to 4 before the break)
      const lastWs = mondayOf(lastRun.date);
      const before = [0, 1, 2, 3].map((i) => weekTotal(runs, addDays(lastWs, -7 * i))).filter((t) => t > 0);
      const preBreak = before.reduce((a, b) => a + b, 0) / Math.max(before.length, 1);
      volume = preBreak * (gap < 28 ? 0.7 : 0.5);
      allowHard = false;
      notes.push(`You've had ${gap} days off, so volume is reduced while you rebuild.`);
    } else if (pain) {
      phase = 'recovery';
      volume = Math.min(volume, lastWeek || volume) * 0.7;
      allowHard = false;
      notes.push('You reported pain recently, so this week is lighter with no hard sessions. If pain persists, see a health professional.');
    } else if ((trainedWeeks + 1) % RULES.cutbackEvery === 0) {
      phase = 'cutback';
      volume = volume * RULES.cutbackFactor;
      notes.push('Cutback week: lower volume so your body can absorb recent training.');
    } else {
      volume = volume * RULES.weeklyIncrease;
      notes.push('Build week: a small, gradual increase on your recent average.');
    }
  }

  if (profile.experience === 'beginner' && trainedWeeks < RULES.beginnerNoHardWeeks) {
    if (allowHard) notes.push(`Hard sessions start after ${RULES.beginnerNoHardWeeks} consistent weeks; for now, every run is easy.`);
    allowHard = false;
  }

  // taper
  let raceIdx = -1;
  if (profile.raceDate && profile.goal !== 'fitness') {
    const daysToRace = daysBetween(weekStart, profile.raceDate);
    if (daysToRace >= 0 && daysToRace < RULES.taperDays) {
      phase = 'taper';
      const f = daysToRace < 7 ? 0.5 : daysToRace < 14 ? 0.65 : 0.8;
      volume = Math.max(avg3, volume) * f;
      notes.push('Taper: less volume before race day so you arrive fresh.');
      if (daysToRace < 7) raceIdx = daysToRace;
    }
  }

  volume = round500(volume);
  const cap = longest30 > 0 ? longest30 * RULES.spikeCaution : RULES.coldStartLongestM[profile.experience];
  const share = profile.goal === 'marathon' ? RULES.longRunShareMarathon : RULES.longRunShare;

  const runDays = pickRunDays(profile.daysPerWeek, profile.longRunDay);
  const sessions: PlannedSession[] = Array.from({ length: 7 }, (_, i) => ({
    date: addDays(weekStart, i),
    type: 'rest' as SessionType,
    distanceM: 0,
    target: '',
    purpose: 'Rest and recover',
  }));

  if (raceIdx >= 0) {
    const raceDist: Record<Goal, number> = { fitness: 0, '5k': 5000, '10k': 10000, half: 21097, marathon: 42195 };
    sessions[raceIdx] = { date: addDays(weekStart, raceIdx), type: 'race', distanceM: raceDist[profile.goal], target: target('race', profile), purpose: 'Race day. Good luck!' };
  }

  const available = runDays.filter((d) => d !== raceIdx && (raceIdx < 0 || d < raceIdx || d > raceIdx + 1));
  let remaining = volume;
  // long run
  if (raceIdx < 0 && available.includes(profile.longRunDay)) {
    const long = round500(Math.min(Math.max(volume * share, volume / runDays.length), cap));
    sessions[profile.longRunDay] = { date: addDays(weekStart, profile.longRunDay), type: 'long', distanceM: long, target: target('long', profile), purpose: 'Builds endurance' };
    remaining -= long;
  }
  // quality session: not adjacent to the long run, ≤ 20% of volume
  const others = available.filter((d) => d !== profile.longRunDay || raceIdx >= 0);
  if (allowHard && others.length >= 2) {
    const qDay = others.find((d) => Math.abs(d - profile.longRunDay) > 1 && Math.abs(d - profile.longRunDay) < 6) ?? others[0];
    const qType: SessionType = toDate(weekStart).getTime() / 604800000 % 2 < 1 ? 'tempo' : 'intervals';
    const q = round500(Math.min(volume * RULES.qualityShareMax, cap));
    sessions[qDay] = { date: addDays(weekStart, qDay), type: qType, distanceM: q, target: target(qType, profile), purpose: qType === 'tempo' ? 'Raises the pace you can sustain' : 'Builds speed and running economy' };
    remaining -= q;
  }
  const easyDays = others.filter((d) => sessions[d].type === 'rest');
  if (easyDays.length) {
    const longM = sessions.find((x) => x.type === 'long')?.distanceM ?? cap;
    // easy runs stay shorter than the long run (≤ 80% of it)
    const each = round500(Math.min(Math.max(remaining, 0) / easyDays.length, cap, longM * 0.8));
    for (const d of easyDays) {
      if (each <= 0) continue;
      sessions[d] = { date: addDays(weekStart, d), type: 'easy', distanceM: Math.max(each, 2000), target: target('easy', profile), purpose: 'Aerobic base at an easy effort' };
    }
  }

  // R-SAFE-01 self-check: no planned run may trigger the session-spike flag
  for (const s of sessions) {
    if (s.type === 'rest' || s.type === 'race') continue;
    const ref = longestBefore(runs, s.date) || RULES.coldStartLongestM[profile.experience] / RULES.spikeCaution;
    const max = Math.floor((ref * RULES.spikeCaution) / 500) * 500;
    if (s.distanceM > max) s.distanceM = Math.max(max, 1000);
  }

  return {
    weekStart,
    targetVolumeM: sessions.reduce((a, s) => a + (s.type === 'race' ? 0 : s.distanceM), 0),
    phase,
    sessions,
    notes,
  };
}
