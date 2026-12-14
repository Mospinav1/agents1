---
description: Run the running-coach agent team through one phase (or a single feature) of the build pipeline
argument-hint: [phase number or feature/story ID, e.g. "0" or "F3"]
---

Act as the conductor described in `CLAUDE.md` for: **$ARGUMENTS**

1. Read `CLAUDE.md`, `docs/TEAM.md`, `docs/DECISIONS.md` and the current `docs/handoffs/` files.
2. Work out which agents this phase or feature needs and in what order. Run independent agents in
   parallel.
3. Invoke each agent with the template in `CLAUDE.md`, naming exactly which files it reads and writes.
4. After the builders, always run the gates: `sentinel-qa`, then `coach-marlowe` (if engine output
   changed), then `atlas-product-lead`. Send failures back to the owning agent and repeat.
5. Commit the result, then give me a short report: what was built, gate results,
   and any questions in `docs/handoffs/OPEN_QUESTIONS.md` that need my answer.
