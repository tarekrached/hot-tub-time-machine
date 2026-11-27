# Plan: total added at retest, per-test retest timer, fix additions, quick log

Status: built and reviewed 2026-11-27 (APPROVE-WITH-NITS; spec gaps decided: wizard state moved to localStorage, dashboard pending-dose note; one blocker found on re-review and fixed); awaiting Tarek's go to push/deploy

## Why

On 2026-11-27 Tarek's TA was 40. The wizard recommended 1.5 tbsp baking soda; tapping "Applied — Start Timer" silently saved that 1.5 tbsp. He retested at 50, added another 1.5 tbsp on his own, and, not knowing the first dose had been saved, logged 3 tbsp through "+ Add something else". The log showed 4.5 tbsp for 3 actually added, and there was no way to fix it from the app (fixed by hand in D1). He also measured that TA reads the same at 1 and 3 minutes after dosing: TA (and calcium) need mixing time only, not a 15-minute wait.

What he wants, in his words: record "the start and the end and the total chemical added", no second dose round; a way to fix a wrong addition; and "another option to either jump and do a test or log a chemical addition".

## Decided (do not re-litigate)

- No schema migration. Additions stay `chemical_additions(session_id nullable, chemical, amount_oz)`; names stay the display strings the app already writes.
- No second dose round in the wizard. One total per dose card per test.
- Retest timer: TA 2 min, calcium 2 min, pH stays 15 min. Bromine has no timer (advisory only) and stays that way.
- Delete needs a second tap (inline "Delete? Yes / No"), never `window.confirm`/`alert` (browser dialogs are avoided; the app is used one-handed on a phone).
- Standalone additions (logged outside a test session) are saved with `session_id = NULL`. They count for the weekly-dose recency check exactly like session additions (`getLastAdditionTimes` already ignores session; keep it that way).

## Required behaviour (defines done)

1. **Total added at retest.** "Applied — Start Timer" saves nothing; it carries the amounts typed on the recommendation step into the timer/retest steps. The timer step shows what's planned ("Baking Soda 1.5 tbsp"). The retest step shows, per dose card, a box labelled "Total <chemical> added" prefilled with the recommendation-step amount and unit, with the same oz/tbsp/tsp toggle. Submit saves the after-reading and those totals (amount > 0 only). "Skip Re-test" also saves the totals (the dose went in; there's just no reading). "Applied — Skip Re-test" keeps saving immediately with the entered amounts, as today. "Didn't add anything" saves nothing. Each dose is saved exactly once whichever path is taken, including after a reload mid-timer (state is persisted in sessionStorage; persist the pending totals too).
2. **Labels.** On the recommendation step, the amount box is labelled "Amount added" (visible text, not just aria).
3. **Per-test retest timer.** Replace `RETEST_SECONDS` with a per-test map (`ta: 120, calcium: 120, ph: 900`). Both places that start a timer and the `<Timer durationSeconds>` use the current test's value. A persisted `timerEndsAt` from before the deploy keeps working (it's an absolute time).
4. **Edit and delete additions on the log page** (`/settings/log`). Each addition line gets Edit (amount + unit toggle, prefilled; tablets edited as a tablet count, like the wizard's tablet input) and Delete (two-tap). Implemented as route actions on the log route (`intent: updateAddition | deleteAddition`, addition id validated as a positive integer, amount validated with `parseAdditionInput`-equivalent rules). New `server/db.ts` functions `updateAdditionAmount(db, id, amountOz)` and `deleteAddition(db, id)`.
5. **Standalone additions show on the log.** `getTimeline` includes additions with `session_id IS NULL` as their own entries (type `"addition"`), sorted with the rest, each editable/deletable like session additions.
6. **Quick actions on the dashboard** (`/`):
   - "Log a chemical" opens the same chemical form the wizard uses (chemical select incl. Other and tablets, amount, unit toggle) and saves a standalone addition through a dashboard route action. Extract the form into a shared component (e.g. `app/components/AdditionForm.tsx`) used by both the wizard and the dashboard; don't duplicate it.
   - "Test just this": each status card (or a small button on it) links to `/test?only=<testType>`. The wizard, when it would show the select step for a new session (no saved in-progress state), preselects only that test. If a session is in progress, the existing resume prompt wins and the param is ignored. The user still taps Start.
7. **No regressions:** existing wizard paths (in-range "Next Test", bromine advisory, pH auto-skip, weekly dose card on summary, "+ Add something else" during a session) behave as before. `npm test` and `npm run build` green.

## Steps

1. `shared/chemistry.ts`: `RETEST_SECONDS_BY_TEST` (exported, used by the wizard). Unit test for the map's values.
2. `server/db.ts`: `updateAdditionAmount`, `deleteAddition`, standalone additions in `getTimeline` (extend `TimelineEntry` in `shared/types.ts`). Keep `getSessions`' per-session additions as is.
3. `app/components/AdditionForm.tsx`: extract the wizard's add-chemical form (state, tablet handling, validation via `shared/additions`) into a component taking an `onSave(addition)` / fetcher submit callback and `busy` flag. Wizard uses it; behaviour unchanged.
4. Wizard (`app/routes/_layout.test.tsx`): pending totals in `WizardState` (old saved state without the field must load, default empty); "Amount added" label; timer step shows planned doses; retest step totals UI; save on Submit / Skip Re-test; per-test timer; `?only=` preselect.
5. Log route: actions + edit/delete UI + standalone entries. Styles in `app/styles/timeline.module.css`.
6. Dashboard route: action for standalone addition (`sessionId` null), "Log a chemical" button + form, per-card "test just this" links. Revalidation shows the saved addition in the dashboard's existing data if it shows any; otherwise a brief "Logged" confirmation.
7. Tests: pure logic where it lives (`tests/chemistry.test.ts`, `tests/additions.test.ts`; add a small pure helper for "which totals to save" or the `?only=` parsing if that's where logic sits). No UI test framework exists; don't add one.

## Plan-review decisions (binding; folded in 2026-11-27)

- **Pending totals live in a new persisted field**, e.g. `pendingTotals?: Record<TestType, { chemical: string; value: string; unit: AmountUnit }[]>`, written when "Applied — Start Timer" is tapped (from the recommendation-step entries). The retest box prefills and saves **only** from this field. If it's missing (state persisted by the old version, whose `handleApplied` already saved the dose), show no totals box and save nothing.
- **Clear and advance at tap time.** On retest Submit and Skip Re-test, submit the totals, then in the same `setState` clear that test's `pendingTotals` and advance — the way the after-reading already saves without waiting (`_layout.test.tsx` ~476-519). Add a `pendingAdditionSave` type `"retest"` whose effect branch only appends to `state.additions` and sets the error. Remove the dead `then: "timer"` path in the additions effect (~389-399) and its union variant. Disable both retest buttons while either fetcher is busy.
- **Start Fresh** on the resume prompt saves any `pendingTotals` before discarding the state (the dose went in; losing it is worse than a missing reading).
- **Errors:** `additionError` stays rendered by the wizard, outside the extracted component, and is also rendered on the retest step.
- **AdditionForm component** takes `defaultChemical`, `busy`, `onSave(addition)`, and an open/close or reset mechanism the parent drives on success; it brings its own styles (own CSS module, or import the wizard's). The dashboard action must not use `parseSessionId` (it rejects null); it saves with `sessionId = null`.
- **`?only=`** is parsed and validated against `TEST_ORDER` in the wizard's loader and passed to `makeInitialState`, so SSR and hydration agree.
- **Timer:** clamp the ring's `progress` to [0, 1] in `app/components/Timer.tsx` (an old 15-min `timerEndsAt` with a 120 s duration would go negative).
- **Tablets on the log edit:** add `ozToTablets` in `shared/chemistry.ts`, reuse it in `formatAddition`, test it.
- Budget direction raised to ~450–550 production lines given the log edit UI and CSS.

## Size budget

Production ~300–450 lines changed (net of the form extraction), tests ~40–100. Direction, not a cap.

## Out of scope

- Second dose round, "add more" prompts.
- Changing dosing math, ranges (label pH 7.2–7.6 / 60-day drain are noted in docs, not adopted), or the pH 15-min timer.
- Drain & Refill logging its additions (separate leftover).
- Editing readings, sessions, or maintenance events; changing an addition's chemical name or time.
- Home Assistant endpoint changes.
- Auth (the app has none; unchanged).

## Gate 0 (executor runs and reports)

- `npm test`, `npm run build` (CI's gate: `.github/workflows/deploy.yml`).
- `npx tsc --noEmit` if it runs clean on main; if main already has type errors, report the count before/after.
- Local smoke: apply migrations + seed to a fresh local D1 in the worktree, `npm run dev`, and exercise with curl/form posts or a browser: a TA session with dose → retest total edited to 3 tbsp → exactly one 1.5 oz row; Skip Re-test path saves once; log page edit and delete; dashboard standalone addition appears on the log; `/test?only=ta` preselects TA only.

## Where the executor stops

Commits on its local branch in the worktree. No push, no PR, no merge to main, no deploy, no `--remote` wrangler commands.
