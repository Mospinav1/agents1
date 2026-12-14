import { useEffect, useMemo, useState } from 'react';
import {
  DISCLAIMER, Flag, Goal, Profile, Run, RunType, addDays, detectFlags, generateWeek, longestBefore,
  mondayOf, weekTotal, formatPace, consecutiveTrainingWeeks,
} from './engine';
import { Data, clearAll, download, load, requestPersistence, save, toCsv, validateBackup } from './store';

const MI = 1609.344;
type Tab = 'home' | 'log' | 'plan' | 'history' | 'settings';

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function App() {
  const [data, setData] = useState<Data>(load);
  const [tab, setTab] = useState<Tab>('home');
  useEffect(() => save(data), [data]);
  useEffect(requestPersistence, []);

  if (!data.profile) {
    return <Onboarding onDone={(profile) => setData({ ...data, profile })} />;
  }
  const profile = data.profile;
  const u = profile.units;
  const dist = (m: number) => `${(m / (u === 'mi' ? MI : 1000)).toFixed(1)} ${u}`;

  return (
    <div className="app">
      <header>
        <h1>🏃 Stride Coach</h1>
      </header>
      <main>
        {tab === 'home' && <Home data={data} dist={dist} go={setTab} />}
        {tab === 'log' && (
          <LogRun
            runs={data.runs}
            units={u}
            dist={dist}
            onSave={(r) => {
              setData({ ...data, runs: [...data.runs, r] });
              setTab('home');
            }}
          />
        )}
        {tab === 'plan' && <Plan data={data} dist={dist} />}
        {tab === 'history' && (
          <History runs={data.runs} dist={dist} units={u} onDelete={(id) => setData({ ...data, runs: data.runs.filter((r) => r.id !== id) })} />
        )}
        {tab === 'settings' && <Settings data={data} setData={setData} />}
      </main>
      <nav aria-label="Main">
        {(
          [
            ['home', '📊', 'Home'],
            ['log', '➕', 'Log run'],
            ['plan', '📅', 'Next week'],
            ['history', '📖', 'History'],
            ['settings', '⚙️', 'Settings'],
          ] as [Tab, string, string][]
        ).map(([t, icon, label]) => (
          <button key={t} className={tab === t ? 'active' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>
            <span aria-hidden>{icon}</span>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

// ---------------- Onboarding ----------------
function Onboarding({ onDone, initial }: { onDone: (p: Profile) => void; initial?: Profile }) {
  const [p, setP] = useState<Profile>(
    initial ?? { experience: 'beginner', goal: 'fitness', daysPerWeek: 3, longRunDay: 6, units: 'km' },
  );
  const [raceKm, setRaceKm] = useState(initial?.recentRaceDistM ? String(initial.recentRaceDistM / 1000) : '');
  const [raceMin, setRaceMin] = useState(initial?.recentRaceTimeS ? String(initial.recentRaceTimeS / 60) : '');
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP({ ...p, [k]: v });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const d = parseFloat(raceKm), t = parseFloat(raceMin);
    onDone({
      ...p,
      raceDate: p.goal === 'fitness' ? undefined : p.raceDate || undefined,
      recentRaceDistM: d > 0 && t > 0 ? d * 1000 : undefined,
      recentRaceTimeS: d > 0 && t > 0 ? t * 60 : undefined,
    });
  }

  return (
    <div className="app">
      <main>
        <form className="card" onSubmit={submit}>
          <h2>{initial ? 'Your profile' : 'Welcome to Stride Coach'}</h2>
          {!initial && <p>Log your runs, get next week's plan, and get warned about risky jumps in distance. Your data stays on this device.</p>}
          <label>
            Experience
            <select value={p.experience} onChange={(e) => set('experience', e.target.value as Profile['experience'])}>
              <option value="beginner">Beginner (new or returning to running)</option>
              <option value="intermediate">Intermediate (running regularly)</option>
              <option value="advanced">Advanced (high mileage, races often)</option>
            </select>
          </label>
          <label>
            Goal
            <select value={p.goal} onChange={(e) => set('goal', e.target.value as Goal)}>
              <option value="fitness">General fitness</option>
              <option value="5k">5K race</option>
              <option value="10k">10K race</option>
              <option value="half">Half marathon</option>
              <option value="marathon">Marathon</option>
            </select>
          </label>
          {p.goal !== 'fitness' && (
            <label>
              Race date (optional)
              <input type="date" value={p.raceDate ?? ''} onChange={(e) => set('raceDate', e.target.value)} />
            </label>
          )}
          <label>
            Runs per week
            <select value={p.daysPerWeek} onChange={(e) => set('daysPerWeek', Number(e.target.value))}>
              {[3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Long run day
            <select value={p.longRunDay} onChange={(e) => set('longRunDay', Number(e.target.value))}>
              {DAY.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Units
            <select value={p.units} onChange={(e) => set('units', e.target.value as 'km' | 'mi')}>
              <option value="km">Kilometres</option>
              <option value="mi">Miles</option>
            </select>
          </label>
          <fieldset>
            <legend>Recent race result (optional, for pace targets)</legend>
            <div className="row">
              <label>
                Distance (km)
                <input inputMode="decimal" value={raceKm} onChange={(e) => setRaceKm(e.target.value)} placeholder="5" />
              </label>
              <label>
                Time (minutes)
                <input inputMode="decimal" value={raceMin} onChange={(e) => setRaceMin(e.target.value)} placeholder="28" />
              </label>
            </div>
          </fieldset>
          <p className="disclaimer">{DISCLAIMER}</p>
          <button className="primary" type="submit">{initial ? 'Save profile' : 'I understand, start'}</button>
        </form>
      </main>
    </div>
  );
}

// ---------------- Flags ----------------
function FlagList({ flags }: { flags: Flag[] }) {
  if (!flags.length) return null;
  const icon = { info: 'ℹ️', caution: '⚠️', warning: '⚠️', high: '🛑' };
  const label = { info: 'Note', caution: 'Caution', warning: 'Warning', high: 'High risk' };
  return (
    <ul className="flags">
      {flags.map((f, i) => (
        <li key={i} className={`flag ${f.severity}`}>
          <strong>
            <span aria-hidden>{icon[f.severity]}</span> {label[f.severity]}:
          </strong>{' '}
          {f.message}
        </li>
      ))}
    </ul>
  );
}

// ---------------- Home ----------------
function Home({ data, dist, go }: { data: Data; dist: (m: number) => string; go: (t: Tab) => void }) {
  const today = localToday();
  const ws = mondayOf(today);
  const weeks = Array.from({ length: 10 }, (_, i) => addDays(ws, -7 * (9 - i)));
  const totals = weeks.map((w) => weekTotal(data.runs, w));
  const max = Math.max(...totals, 1);
  const longest = longestBefore(data.runs, addDays(today, 1));
  const streak = consecutiveTrainingWeeks(data.runs, ws) + (totals[9] > 0 ? 1 : 0);
  const recent = [...data.runs].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3);
  const recentFlags = recent.flatMap((r) => detectFlags(data.runs, r).filter((f) => f.severity !== 'info').map((f) => ({ ...f, message: `${r.date}: ${f.message}` })));

  return (
    <>
      <section className="stats">
        <div className="stat"><span>This week</span><strong>{dist(totals[9])}</strong></div>
        <div className="stat"><span>Longest run (30 days)</span><strong>{dist(longest)}</strong></div>
        <div className="stat"><span>Week streak</span><strong>{streak}</strong></div>
      </section>
      <section className="card">
        <h2>Weekly distance</h2>
        <svg className="chart" viewBox="0 0 300 130" role="img" aria-label={`Weekly distance for the last 10 weeks: ${totals.map(dist).join(', ')}`}>
          {totals.map((t, i) => {
            const h = (t / max) * 100;
            return (
              <g key={i}>
                <rect x={i * 30 + 4} y={110 - h} width={22} height={h} rx={3} className={i === 9 ? 'bar current' : 'bar'} />
                <text x={i * 30 + 15} y={124} textAnchor="middle">{weeks[i].slice(5).replace('-', '/')}</text>
              </g>
            );
          })}
        </svg>
      </section>
      {recentFlags.length > 0 && (
        <section className="card">
          <h2>Recent warnings</h2>
          <FlagList flags={recentFlags} />
        </section>
      )}
      {data.runs.length === 0 ? (
        <section className="card">
          <h2>Get started</h2>
          <p>Log your first run, or look at your starter plan for next week.</p>
          <div className="row">
            <button className="primary" onClick={() => go('log')}>Log a run</button>
            <button onClick={() => go('plan')}>See plan</button>
          </div>
        </section>
      ) : (
        <button className="primary wide" onClick={() => go('log')}>➕ Log a run</button>
      )}
    </>
  );
}

// ---------------- Log run ----------------
function LogRun({ runs, units, dist, onSave }: { runs: Run[]; units: 'km' | 'mi'; dist: (m: number) => string; onSave: (r: Run) => void }) {
  const [date, setDate] = useState(localToday());
  const [distance, setDistance] = useState('');
  const [minutes, setMinutes] = useState('');
  const [type, setType] = useState<RunType>('easy');
  const [rpe, setRpe] = useState('');
  const [pain, setPain] = useState('0');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const distanceM = (parseFloat(distance) || 0) * (units === 'mi' ? MI : 1000);
  const durationS = (parseFloat(minutes) || 0) * 60;
  const flags = useMemo(
    () => (distanceM > 0 ? detectFlags(runs, { date, distanceM, pain: Number(pain) }) : []),
    [runs, date, distanceM, pain],
  );
  const pace = distanceM > 0 && durationS > 0 ? formatPace(durationS / (distanceM / 1000), units) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!(distanceM > 0 && distanceM < 200000)) return setError('Enter a distance between 0 and 200 km.');
    if (!(durationS > 0 && durationS < 36 * 3600)) return setError('Enter a duration in minutes.');
    if (date > localToday()) return setError("The date can't be in the future.");
    onSave({
      id: crypto.randomUUID(), date, distanceM, durationS, type,
      rpe: rpe ? Number(rpe) : undefined, pain: Number(pain) || undefined, notes: notes.trim() || undefined,
    });
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Log a run</h2>
      <div className="row">
        <label>
          Distance ({units})
          <input required inputMode="decimal" autoFocus value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="5.0" />
        </label>
        <label>
          Time (minutes)
          <input required inputMode="decimal" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="30" />
        </label>
      </div>
      {pace && <p className="muted">Pace: {pace} /{units}</p>}
      <div className="row">
        <label>
          Date
          <input type="date" value={date} max={localToday()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Type
          <select value={type} onChange={(e) => setType(e.target.value as RunType)}>
            <option value="easy">Easy</option>
            <option value="long">Long</option>
            <option value="tempo">Tempo</option>
            <option value="intervals">Intervals</option>
            <option value="race">Race</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>
      <div className="row">
        <label>
          Effort (1–10, optional)
          <select value={rpe} onChange={(e) => setRpe(e.target.value)}>
            <option value="">–</option>
            {Array.from({ length: 10 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        <label>
          Pain (0 = none)
          <select value={pain} onChange={(e) => setPain(e.target.value)}>
            {Array.from({ length: 11 }, (_, i) => <option key={i}>{i}</option>)}
          </select>
        </label>
      </div>
      <label>
        Notes (optional)
        <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
      </label>
      <FlagList flags={flags} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary wide" type="submit">Save run{distanceM > 0 ? ` (${dist(distanceM)})` : ''}</button>
    </form>
  );
}

// ---------------- Plan ----------------
function Plan({ data, dist }: { data: Data; dist: (m: number) => string }) {
  const next = addDays(mondayOf(localToday()), 7);
  const plan = useMemo(() => generateWeek(data.runs, data.profile!, next, localToday()), [data, next]);
  const phaseName = { base: 'Starter', build: 'Build', cutback: 'Cutback', taper: 'Taper', return: 'Return', recovery: 'Recovery' };
  return (
    <>
      <section className="card">
        <h2>Next week · {next}</h2>
        <p>
          <span className="pill">{phaseName[plan.phase]} week</span> Planned volume <strong>{dist(plan.targetVolumeM)}</strong>
        </p>
        <ul className="notes">
          {plan.notes.map((n, i) => <li key={i}>{n}</li>)}
          <li>Every run is capped at 110% of your longest run in the last 30 days.</li>
        </ul>
      </section>
      <ol className="plan">
        {plan.sessions.map((s, i) => (
          <li key={s.date} className={`day ${s.type}`}>
            <div className="dayname">{DAY[i]}<small>{s.date.slice(5)}</small></div>
            <div>
              <strong>{s.type === 'rest' ? 'Rest' : `${s.type[0].toUpperCase()}${s.type.slice(1)} · ${dist(s.distanceM)}`}</strong>
              {s.target && <div className="muted">{s.target}</div>}
              <div className="muted">{s.purpose}</div>
            </div>
          </li>
        ))}
      </ol>
      <p className="disclaimer">{DISCLAIMER}</p>
    </>
  );
}

// ---------------- History ----------------
function History({ runs, dist, units, onDelete }: { runs: Run[]; dist: (m: number) => string; units: 'km' | 'mi'; onDelete: (id: string) => void }) {
  const sorted = [...runs].sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!sorted.length) return <section className="card"><h2>History</h2><p>No runs logged yet.</p></section>;
  return (
    <section className="card">
      <h2>History</h2>
      <ul className="history">
        {sorted.map((r) => {
          const flags = detectFlags(runs, r).filter((f) => f.severity !== 'info');
          return (
            <li key={r.id}>
              <div className="row between">
                <div>
                  <strong>{r.date}</strong> · {dist(r.distanceM)} · {Math.round(r.durationS / 60)} min · {formatPace(r.durationS / (r.distanceM / 1000), units)} /{units}
                  <div className="muted">
                    {r.type}{r.rpe ? ` · effort ${r.rpe}/10` : ''}{r.pain ? ` · pain ${r.pain}/10` : ''}{r.notes ? ` · ${r.notes}` : ''}
                  </div>
                </div>
                <button className="small" aria-label={`Delete run on ${r.date}`} onClick={() => confirm('Delete this run?') && onDelete(r.id)}>Delete</button>
              </div>
              <FlagList flags={flags} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------- Settings ----------------
function Settings({ data, setData }: { data: Data; setData: (d: Data) => void }) {
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState(false);
  if (editing) return <Onboarding initial={data.profile!} onDone={(profile) => { setData({ ...data, profile }); setEditing(false); }} />;

  function importFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    f.text().then((t) => {
      let parsed: Data | null = null;
      try { parsed = validateBackup(JSON.parse(t)); } catch { parsed = null; }
      if (!parsed) return setMsg('That file is not a valid Stride Coach backup.');
      if (confirm(`Replace all data on this device with ${parsed.runs.length} runs from the backup?`)) {
        setData({ profile: parsed.profile ?? data.profile, runs: parsed.runs });
        setMsg(`Imported ${parsed.runs.length} runs.`);
      }
    });
    e.target.value = '';
  }

  return (
    <>
      <section className="card">
        <h2>Profile</h2>
        <p className="muted">
          {data.profile!.experience} · goal: {data.profile!.goal}{data.profile!.raceDate ? ` on ${data.profile!.raceDate}` : ''} · {data.profile!.daysPerWeek} runs/week · {data.profile!.units}
        </p>
        <button onClick={() => setEditing(true)}>Edit profile</button>
      </section>
      <section className="card">
        <h2>Your data</h2>
        <p className="muted">Everything is stored only in this browser on this device. Nothing is sent to a server. Export a backup regularly: clearing your browser data deletes it.</p>
        <div className="row wrap">
          <button onClick={() => download('stride-coach-backup.json', JSON.stringify(data, null, 2), 'application/json')}>Export backup (JSON)</button>
          <button onClick={() => download('stride-coach-runs.csv', toCsv(data.runs), 'text/csv')}>Export runs (CSV)</button>
          <label className="button">
            Import backup
            <input type="file" accept="application/json,.json" onChange={importFile} hidden />
          </label>
        </div>
        {msg && <p role="status">{msg}</p>}
      </section>
      <section className="card danger">
        <h2>Delete all data</h2>
        <p className="muted">Removes your profile and every run from this device. This can't be undone.</p>
        <button
          className="danger"
          onClick={() => {
            if (confirm('Delete your profile and all runs from this device?')) {
              clearAll();
              setData({ profile: null, runs: [] });
            }
          }}
        >
          Delete everything
        </button>
      </section>
      <section className="card">
        <h2>About</h2>
        <p className="disclaimer">{DISCLAIMER}</p>
        <p className="muted">
          Spike warnings follow Frandsen et al., Br J Sports Med 2025 (single runs more than 10% longer than your longest run in the past 30 days) and Nielsen et al., JOSPT 2014 (weekly increases over 30%).
        </p>
      </section>
    </>
  );
}
