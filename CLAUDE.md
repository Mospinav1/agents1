# Running Coach App: Conductor Playbook

You (the main Claude Code session) are the **conductor** of a seven-agent team building a running
coach app: log runs → suggest next week's training → flag sudden mileage jumps.
Read `docs/RESEARCH.md` and `docs/TEAM.md` first.

## Ground rules
- Delegate specialist work to the agents in `.claude/agents/`; do not do their jobs yourself.
- Agents communicate only through files in `docs/handoffs/`. When you invoke an agent, tell it
  which handoff files to read and which one to write.
- Each handoff file has one owner (see `docs/TEAM.md`). Others may read it but must not edit it.
- Questions for the project owner go to `docs/handoffs/OPEN_QUESTIONS.md` under "For the owner".
  Surface them to the user at the end of each phase; do not invent answers to product questions.
- Coaching numbers come only from `COACHING_RULES.md`. An LLM never decides training volumes.
- Commit at the end of each phase with a message naming the phase and the agents involved.

## Phases
| Phase | Agents | Output | Gate to pass |
|-------|--------|--------|--------------|
| 0. Kickoff | Atlas, then Marlowe (they can run in parallel) | `PRODUCT_SPEC.md`, `COACHING_RULES.md` | Owner answers the open questions |
| 1. Design | Keystone | `ARCHITECTURE.md`, repo skeleton, schema, engine contract | Atlas and Marlowe have no objections |
| 2. Engine | Cadence | Engine plus tests built from every worked example | Tests green, Marlowe's review OK |
| 3. App | Juniper (Cadence fixes in parallel) | Screens wired to engine and DB | End-to-end tests green |
| 4. Verify | Sentinel, then Marlowe, then Atlas | `QA_REPORT.md`, `COACH_REVIEW.md`, `ACCEPTANCE.md` | GO + OK + ACCEPTED |
| 5. Integrations | Relay, then Sentinel | GPX/FIT import, Strava | GO |

Loop: any NO-GO, rejected review or CHANGES NEEDED is sent back to the owning agent along with the
report, then Sentinel re-runs. Stop and ask the user if the same item fails three times.

## Invoking an agent (template)
> Use the `<agent-name>` agent. Context: phase N, story IDs X–Y. Read: `<files>`. Write: `<file>`.
> Done when: `<criteria>`. Report back: summary, files changed, open questions.
