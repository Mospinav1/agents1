import { describe, it, expect } from 'vitest';
import { detectFlags, generateWeek, longestBefore, mondayOf, riegel, Run, Profile, addDays, RULES } from './engine';

let n = 0;
const run = (date: string, km: number, extra: Partial<Run> = {}): Run => ({
  id: String(++n), date, distanceM: km * 1000, durationS: km * 360, type: 'easy', ...extra,
});
const profile: Profile = { experience: 'intermediate', goal: '10k', daysPerWeek: 4, longRunDay: 6, units: 'km' };

/** 6 steady weeks: Tue 6, Thu 6, Sun 10 km, ending Sunday 2026-12-06. */
function steady(): Run[] {
  const out: Run[] = [];
  for (let w = 0; w < 6; w++) {
    const mon = addDays('2026-10-26', w * 7);
    out.push(run(addDays(mon, 1), 6), run(addDays(mon, 3), 6), run(addDays(mon, 6), 10, { type: 'long' }));
  }
  return out;
}

describe('dates', () => {
  it('finds Monday of the week', () => {
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
  });
});

describe('session spike (R-SPIKE-01)', () => {
  const h = [run('2026-12-01', 10)];
  it('excludes the run date and looks back 30 days', () => {
    expect(longestBefore(h, '2026-12-10')).toBe(10000);
    expect(longestBefore(h, '2026-12-01')).toBe(0);
    expect(longestBefore(h, '2027-01-01')).toBe(0);
  });
  it('does not flag exactly 110%', () => {
    expect(detectFlags(h, { date: '2026-12-10', distanceM: 11000 }).find((f) => f.ruleId === 'R-SPIKE-01')).toBeUndefined();
  });
  it.each([
    [11.5, 'caution'],
    [13.5, 'warning'],
    [21, 'high'],
  ])('flags %s km as %s', (km, sev) => {
    const f = detectFlags(h, { date: '2026-12-10', distanceM: km * 1000 }).find((x) => x.ruleId === 'R-SPIKE-01');
    expect(f?.severity).toBe(sev);
  });
  it('does not flag the very first run', () => {
    expect(detectFlags([], { date: '2026-12-10', distanceM: 5000 })).toEqual([]);
  });
});

describe('other flags', () => {
  it('flags a weekly jump over 30% (R-WEEK-01)', () => {
    const h = steady();
    const thisWeek = [run('2026-12-08', 10), run('2026-12-10', 10)];
    const f = detectFlags([...h, ...thisWeek], { date: '2026-12-12', distanceM: 10000 });
    expect(f.some((x) => x.ruleId === 'R-WEEK-01')).toBe(true);
  });
  it('flags a return after 14+ days (R-GAP-01)', () => {
    const f = detectFlags([run('2026-11-01', 5)], { date: '2026-11-20', distanceM: 5000 });
    expect(f.some((x) => x.ruleId === 'R-GAP-01')).toBe(true);
  });
  it('flags pain of 4/10 or more (R-PAIN-01)', () => {
    const f = detectFlags([], { date: '2026-11-20', distanceM: 5000, pain: 5 });
    expect(f.some((x) => x.ruleId === 'R-PAIN-01')).toBe(true);
  });
});

describe('plan generator', () => {
  const ws = '2026-12-07';
  const planned = (p: ReturnType<typeof generateWeek>) => p.sessions.filter((s) => s.type !== 'rest');

  it('builds a 7-day week with the requested number of runs', () => {
    const p = generateWeek(steady(), profile, ws);
    expect(p.sessions).toHaveLength(7);
    expect(planned(p)).toHaveLength(4);
    expect(p.sessions.some((s) => s.type === 'rest')).toBe(true);
  });

  it('never plans a run the spike detector would flag (R-SAFE-01)', () => {
    for (const exp of ['beginner', 'intermediate', 'advanced'] as const) {
      for (const days of [3, 4, 5, 6]) {
        for (const history of [[], steady(), [run('2026-12-05', 3)]]) {
          const p = generateWeek(history, { ...profile, experience: exp, daysPerWeek: days }, ws);
          for (const s of planned(p)) {
            const f = detectFlags(history, { date: s.date, distanceM: s.distanceM });
            expect(f.filter((x) => x.ruleId === 'R-SPIKE-01')).toEqual([]);
          }
        }
      }
    }
  });

  it('keeps the long run within 110% of the 30-day longest', () => {
    const p = generateWeek(steady(), profile, ws);
    const long = p.sessions.find((s) => s.type === 'long')!;
    expect(long.distanceM).toBeLessThanOrEqual(11000);
  });

  it('never increases volume after pain (R-PAIN)', () => {
    const h = steady();
    h.push(run('2026-12-06', 8, { pain: 6 }));
    const p = generateWeek(h, profile, ws);
    expect(p.phase).toBe('recovery');
    expect(p.sessions.every((s) => !['tempo', 'intervals'].includes(s.type))).toBe(true);
    expect(p.targetVolumeM).toBeLessThan(22000);
  });

  it('gives beginners no hard sessions early on', () => {
    const threeWeeks = steady().filter((r) => r.date >= '2026-11-16');
    const p = generateWeek(threeWeeks, { ...profile, experience: 'beginner' }, ws);
    expect(p.sessions.every((s) => !['tempo', 'intervals'].includes(s.type))).toBe(true);
  });

  it('cold-starts with no history', () => {
    const p = generateWeek([], { ...profile, experience: 'beginner' }, ws);
    expect(p.phase).toBe('base');
    expect(p.targetVolumeM).toBeGreaterThan(0);
    expect(p.targetVolumeM).toBeLessThanOrEqual(RULES.coldStartWeeklyM.beginner + 2000);
  });

  it('tapers and schedules the race in race week', () => {
    const p = generateWeek(steady(), { ...profile, raceDate: '2026-12-13' }, ws);
    expect(p.phase).toBe('taper');
    expect(p.sessions[6].type).toBe('race');
  });

  it('keeps every easy run shorter than the long run', () => {
    for (const days of [3, 4, 5, 6]) {
      const p = generateWeek(steady(), { ...profile, daysPerWeek: days }, ws);
      const long = p.sessions.find((s) => s.type === 'long')!.distanceM;
      for (const s of p.sessions.filter((x) => x.type === 'easy')) expect(s.distanceM).toBeLessThan(long);
    }
  });

  it('does not plan hard days back to back', () => {
    const p = generateWeek(steady(), { ...profile, daysPerWeek: 6 }, ws);
    const hard = p.sessions.map((s) => ['long', 'tempo', 'intervals'].includes(s.type));
    for (let i = 1; i < 7; i++) expect(hard[i] && hard[i - 1]).toBe(false);
  });
});

describe('return after a break (R-GAP)', () => {
  it('rebuilds from the pre-break level, reduced', () => {
    const h = steady(); // ~22 km/week, last run 2026-12-06
    const p = generateWeek(h, profile, '2026-12-21'); // 15 days off
    expect(p.phase).toBe('return');
    expect(p.targetVolumeM).toBeGreaterThanOrEqual(12000);
    expect(p.targetVolumeM).toBeLessThan(22000);
    expect(p.sessions.every((s) => !['tempo', 'intervals'].includes(s.type))).toBe(true);
  });
});

describe('plan as of today', () => {
  it('uses the in-progress week and ignores weeks before the first run', () => {
    // new runner: 3 runs this week (Mon 2026-12-07 … ), planning next week on Saturday
    const h = [run('2026-12-07', 8), run('2026-12-09', 6), run('2026-12-12', 10)];
    const p = generateWeek(h, profile, '2026-12-14', '2026-12-12');
    expect(p.targetVolumeM).toBeGreaterThanOrEqual(20000);
    expect(p.targetVolumeM).toBeLessThanOrEqual(30000);
  });
  it('does not let an empty Monday shrink the plan', () => {
    const p1 = generateWeek(steady(), profile, '2026-12-14', '2026-12-07');
    expect(p1.targetVolumeM).toBeGreaterThan(20000); // ~22 km/week history, build week
  });
});

describe('paces', () => {
  it('Riegel predicts a slower pace for longer distance', () => {
    const t10 = riegel(5000, 1500, 10000);
    expect(t10).toBeGreaterThan(3000);
    expect(Math.round(t10)).toBe(3127);
  });
});
