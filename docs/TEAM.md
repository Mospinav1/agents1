# The Team

Seven specialist agents (Claude Code subagents in `.claude/agents/`) plus a conductor. The
**conductor is the main Claude Code session**. It reads `CLAUDE.md`, calls each agent in
turn, passes their outputs along, and reports back to you. Subagents cannot call each other
directly, so all collaboration goes through the conductor and through **shared handoff files** in
`docs/handoffs/`.

| Agent | Role | Personality in one line | Owns |
|-------|------|-------------------------|------|
| **Atlas** (`atlas-product-lead`) | Product lead | Calm, decisive, protective of scope: "what's the smallest thing a runner would use this week?" | `PRODUCT_SPEC.md`, `ACCEPTANCE.md` |
| **Coach Marlowe** (`coach-marlowe`) | Sports-science lead | Veteran coach, evidence first, skeptical of folklore, protective of the runner | `COACHING_RULES.md`, `COACH_REVIEW.md` |
| **Keystone** (`keystone-architect`) | Systems architect | Methodical, likes boring tech and clean seams, writes down every *why* | `ARCHITECTURE.md`, repo skeleton, schema |
| **Cadence** (`cadence-engine`) | Engine developer | Precise, writes tests first, literal-minded on purpose | The coaching engine (metrics, spike detector, plan generator) |
| **Juniper** (`juniper-frontend`) | UX & frontend | Empathetic; designs for one thumb after a hard run | Screens, charts, accessibility, end-to-end tests |
| **Sentinel** (`sentinel-qa`) | QA, safety & privacy | Polite, relentless, slightly paranoid; reports, never fixes | `QA_REPORT.md`, GO / NO-GO |
| **Relay** (`relay-integrations`) | Integrations (phase 2) | Resourceful translator between messy outside data and the clean model | GPX/FIT import, Strava sync, dedup |

## How they collaborate

```
            You (owner)
                │  goals, answers to open questions, approvals
                ▼
     ┌──────── Conductor (main session, follows CLAUDE.md) ────────┐
     │                                                              │
  1. Atlas ──► PRODUCT_SPEC.md ─────────────┐                       │
  2. Marlowe ► COACHING_RULES.md ───────────┤  (1 and 2 can run      │
                                            │   at the same time)    │
  3. Keystone ► ARCHITECTURE.md + skeleton ◄┘                       │
  4. Cadence (engine) ║ Juniper (UI) ║ Relay (phase 2)   in parallel│
  5. Marlowe ► COACH_REVIEW.md  (is the plan output good coaching?) │
  6. Sentinel ► QA_REPORT.md   (GO / NO-GO)                         │
  7. Atlas ► ACCEPTANCE.md     (does it meet the spec?)             │
     │   any NO-GO or CHANGES NEEDED → back to the owning agent     │
     └──────────────────────────────────────────────────────────────┘
```

Shared memory:
- `docs/RESEARCH.md`: the research brief everyone starts from.
- `docs/handoffs/*.md`: each file has exactly one owner, and everyone else reads it.
- `docs/handoffs/OPEN_QUESTIONS.md`: questions between agents, or for you.
- `docs/DECISIONS.md`: a log of every decision, with its reason, tagged with the agent's name.

Quality gates (nothing ships unless all three pass):
1. **Coach gate.** Marlowe signs off that sample plans are sound for 4 runner personas.
2. **Safety gate.** Sentinel confirms every safety invariant holds: no self-flagged plans, pain overrides progression, disclaimer present, data isolation.
3. **Product gate.** Atlas confirms the acceptance criteria are met.
