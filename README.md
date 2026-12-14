# agentsrunning: Stride Coach

**Live app:** https://agentsrunning-coach.netlify.app

A running-coach web app: log your runs, get next week's training plan, and get warned about
sudden jumps in distance. It was planned by a team of seven Claude Code agents (see `docs/TEAM.md`).

## Features (v1)
- **Log a run** in a few taps: distance, time, type, effort and pain. Pace is calculated.
- **Spike warnings**, shown before you save:
  - a single run more than 10% longer than your longest run in the past 30 days (Frandsen et al., *BJSM* 2025);
  - a weekly jump of more than 30% (Nielsen et al., *JOSPT* 2014);
  - returning after a break;
  - pain of 4/10 or more.
- **Next week's plan:** 7 days with build, cutback, taper, return and recovery phases. It includes an
  80/20 easy/hard split, keeps beginners on easy runs only, and sets paces from a recent race
  (Riegel's formula). The plan **never suggests a run its own spike check would flag**.
- **Dashboard** with weekly totals, a 10-week chart, the longest recent run and a streak.
- **Privacy:** local-first, so data never leaves your device. Includes JSON/CSV export, backup import and delete-all.
- Installable on a phone home screen (PWA), with km/mi units and a medical disclaimer.

## Run locally
```bash
npm install
npm test        # 23 engine tests
npm run dev
```

## Project map
- `src/engine.ts`: the pure coaching engine (rules in `RULES`); tests in `src/engine.test.ts`
- `src/App.tsx`, `src/store.ts`: the screens and on-device storage
- `docs/RESEARCH.md`: the research brief · `docs/TEAM.md`: the agent team · `CLAUDE.md`: the conductor playbook
- `docs/handoffs/PRODUCT_SPEC.md`: the product spec (Atlas) · `docs/DECISIONS.md`: the decision log
