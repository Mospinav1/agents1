import { Profile, Run } from './engine';

// Local-first: everything stays in this browser (localStorage). No server, no accounts.
const KEY = 'stride-coach-v1';

export interface Data {
  profile: Profile | null;
  runs: Run[];
}

export function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (Array.isArray(d.runs)) return { profile: d.profile ?? null, runs: d.runs };
    }
  } catch {
    /* corrupted data: start fresh */
  }
  return { profile: null, runs: [] };
}

export function save(d: Data) {
  localStorage.setItem(KEY, JSON.stringify(d));
}

export function clearAll() {
  localStorage.removeItem(KEY);
}

export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => undefined);
}

export function validateBackup(x: unknown): Data | null {
  if (!x || typeof x !== 'object') return null;
  const d = x as Data;
  if (!Array.isArray(d.runs)) return null;
  const ok = d.runs.every(
    (r) => typeof r.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && typeof r.distanceM === 'number' && r.distanceM >= 0 && typeof r.durationS === 'number',
  );
  return ok ? { profile: d.profile ?? null, runs: d.runs } : null;
}

export function toCsv(runs: Run[]): string {
  const head = 'date,distance_km,duration_min,type,rpe,pain,notes';
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [...runs]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((r) => [r.date, (r.distanceM / 1000).toFixed(2), (r.durationS / 60).toFixed(1), r.type, r.rpe ?? '', r.pain ?? '', esc(r.notes ?? '')].join(','));
  return [head, ...rows].join('\n');
}

export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
