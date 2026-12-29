# Report: 003-streaks (baseline)

## Summary

Each active habit with a goal now shows `Streak: n weeks` or `Streak: n months` next to its progress on the Goals page.
The server calculates it on request and returns it as `streakCount` from `GET /api/goals/progress`.
There are no schema, migration or dependency changes.

## Checks

| Check | Result |
| --- | --- |
| SPEC-001 server tests (`goals.test.ts`) | PASS: 22 |
| SPEC-002 server tests (`goal-progress.test.ts`) | PASS: 29, after one expected-value update (see notes) |
| Harness tests (`harness.test.ts`) | PASS: 2 |
| New SPEC-003 server tests (`goal-streaks.test.ts`) | PASS: 11, covering AC1–AC7 and the first supported period |
| `npm --prefix app run build` | PASS |
| `npm --prefix app run format:check` | PASS |

The new tests were written by the same agent that wrote the feature, after the implementation. They are not
independent acceptance tests and were not run against the code before the feature existed.

## UI scenarios

Run with Playwright MCP (scripted in `ui-check.js`) against `baseline-app` with fresh data.
D = 2026-12-30, unchanged at the end of the run. The page was never reloaded during UI1–UI8.

| # | Result | Expected | Observed | Screenshot |
| --- | --- | --- | --- | --- |
| UI1 | PASS | Run `Streak: 0 weeks`; Read no streak; Old hidden | As expected | `screenshots/UI1.png` |
| UI2 | PASS | Run `Streak: 2 weeks` | `Streak: 2 weeks` with entries on 2026-12-16 and 2026-12-23 | `screenshots/UI2.png` |
| UI3 | PASS | Run `Streak: 3 weeks`, `Goal reached` | As expected, after an entry on D | `screenshots/UI3.png` |
| UI4 | PASS | Run `Streak: 2 weeks` | `Streak: 2 weeks` at 2026-12-23 | `screenshots/UI4.png` |
| UI5 | PASS | Run `Streak: 1 week` | As expected, after deleting the 2026-12-23 entry | `screenshots/UI5.png` |
| UI6 | PASS | Run `Streak: 0 weeks` | As expected, with target 2 | `screenshots/UI6.png` |
| UI7 | PASS | Read `Streak: 1 month`; Run keeps its own | Read `Streak: 1 month`, Run `Streak: 0 weeks` | `screenshots/UI7.png` |
| UI8 | PASS | Run `No goal`, no streak; Read's streak remains | As expected; Read `Streak: 1 month` | `screenshots/UI8.png` |

An earlier browser run was discarded because of a mistake in the check script, not in the app: it logged the second
UI2 entry three weeks back (2026-12-09) instead of two, so UI2–UI4 did not match the scenario. The script was fixed,
the app was restarted with a fresh database, and all scenarios were rerun. The results and screenshots are from the
second run. No application fixes were needed. The older console log belongs to the discarded run.

Also checked in the browser:

- The streak is hidden with an empty date, while loading, and after a failed request. Goal controls stay visible.
  Retry brings the streak back. The two 500 errors in the console log were forced by this check.
- At 390 px width the page does not overflow (`screenshots/extra-mobile.png`).

## Notes for the reviewer

- `goal-progress.test.ts` (AC1) compares the whole progress item, so `streakCount: 0` was added to its expected value.
  No other existing test changed.
- The two separate week and month count queries were replaced by one query for entries per habit and day. Progress and
  streak therefore always use the same data. It reads each goal habit's history up to the end of the selected period.
- The Week page runs Sunday–Saturday, while goal weeks run Monday–Sunday as the spec requires.
- `baseline-app` creates a temporary `runs/baseline-app-*` folder (log and test database) on each start. It was
  started twice in this run, and the folders were not deleted.

## Changed files

New:

- `app/server/tests/goal-streaks.test.ts`

Modified:

- `app/server/src/services/goalProgress.service.ts`
- `app/server/tests/goal-progress.test.ts`
- `app/client/src/types/index.ts`
- `app/client/src/components/goals/GoalProgressDisplay.tsx`

Run outputs: `report.md`, `ui-check.js` and `screenshots/` in this run directory.

RESULT: IMPLEMENTED
