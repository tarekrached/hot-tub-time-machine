# Leftovers

- **Measure how long pH takes to settle after borax** (2026-11-14): next borax dose, read pH at 3 min and at 10 min on the low pump. If they match, shorten the pH re-test timer (`RETEST_SECONDS` in `app/routes/_layout.test.tsx`, currently 15 min) to 3–5 min. Also read at 20–30 min, sample elbow-deep away from the filter well, and repeat on two occasions; if it holds, make the retest timer per-test.
- **Read bromine 24 h and 48 h after a shock** (2026-11-14): how long until it's under 10. Feeds the dose-size question in `docs/weekly-routine.md`.
- **Drain & Refill doesn't log its sodium bromide/bleach as additions** (2026-11-14): the flow on the maintenance page uses hardcoded strings, so a last-shock query misses refill shocks.

- **Push/deploy the total-added + quick-log build** (2026-11-27): branch `worktree-agent-aa2295894dded214d` (worktree `.claude/worktrees/agent-aa2295894dded214d`), reviewed, rebased on main; waiting on Tarek's go to fast-forward main and push (push = deploy). Plan: `plans/PLAN-total-added-and-quick-log.md`.
- **Small follow-ups from that build's review** (2026-11-27): the log page's Edit opens baking soda/borax in oz, should open in tbsp; re-saving an unchanged tablet line rounds a hand-fixed oz value to whole tablets; widen `ChemicalAddition.chemical` in `shared/types.ts` to `string` (drops a cast); the wizard reads saved state during the first client render, so resuming a session mismatches the server render on hydration (pre-existing, more frequent now state is in localStorage).
