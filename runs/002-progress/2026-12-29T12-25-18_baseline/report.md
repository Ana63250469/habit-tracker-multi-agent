# Report: 002-progress (baseline)

## Summary

The Goals page now shows progress toward each habit's weekly or monthly target for a selectable `Progress date`.
Progress is calculated on request by the new `GET /api/goals/progress?date=YYYY-MM-DD`; nothing is stored.
There are no schema, migration or dependency changes.

## Checks

| Check | Result |
| --- | --- |
| Existing server tests | PASS: 24 (22 in `goals.test.ts`, 2 in `harness.test.ts`) |
| New server tests | PASS: 29 (`goal-progress.test.ts`, covering AC1–AC10) |
| `npm --prefix app run build` | PASS |
| `npm --prefix app run format:check` | PASS (two files were reformatted after the first check) |

The new tests were written by the same agent that wrote the feature, after the implementation. They are not
independent acceptance tests and were not run against the code before the feature existed.

## UI scenarios

Run with Playwright MCP (scripted in `ui-check.js`) against `baseline-app` with fresh data.
D = 2026-12-29, unchanged at the end of the run. No application fixes were needed.

| # | Result | Observed | Screenshot |
| --- | --- | --- | --- |
| UI1 | PASS | Progress date is D; Run and Read show `No goal`; Old is not listed | `screenshots/UI1.png` |
| UI2 | PASS | `0 of 3 completed this week`, `2026-12-28 – 2027-01-03`, value 0, no `Goal reached` | `screenshots/UI2.png` |
| UI3 | PASS | Without a reload: `2 of 3 completed this week`, value 66 | `screenshots/UI3.png` |
| UI4 | PASS | `3 of 3 completed this week`, value 100, `Goal reached` | `screenshots/UI4.png` |
| UI5 | PASS | `4 of 3 completed this week`, value 100, `Goal reached` | `screenshots/UI5.png` |
| UI6 | PASS | First deletion: 3 of 3, value 100, `Goal reached`. Second: 2 of 3, value 66, no label | `screenshots/UI6.png` |
| UI7 | PASS | `2 of 4 completed this month`, `2026-12-01 – 2026-12-31`, value 50; same after reload | `screenshots/UI7.png` |
| UI8 | PASS | 2027-01-01: 0 of 4. Back at D: 2 of 4 | `screenshots/UI8.png` |
| UI9 | PASS | Run shows `No goal` and no progress; Read unchanged | `screenshots/UI9.png` |
| UI10 | PASS | Page width is 390 of 390 px on all five pages; all render; no JavaScript errors | `screenshots/UI10.png`, `UI10-*.png` |

For UI10, Run was given a new weekly goal (target 2) so that the progress layout was also checked on mobile.
On Today, Week, Month and Habits the check covered rendering and page width, not every control.

The first browser attempt was discarded: Playwright MCP stopped waiting at the confirm dialog and the observations were
lost. The app was restarted with a fresh database and all scenarios were rerun; the results above are from that run.
The older of the two console logs belongs to the discarded attempt.

Also checked in the browser:

- Empty date: the error message appears, progress is hidden, and no progress request is sent (`extra-invalid-date.png`).
- Editing an entry's notes leaves the count at 2.
- With the progress request forced to return 500: `Loading progress...` appears without old values, then
  `Could not load progress.` with `Retry` (`extra-error.png`). A goal could still be set. Retry requested the selected
  date and recovered. The four 500 errors in the console log come from this check.

## Notes for the reviewer

- After a failed request the app's existing query setting retries once automatically, so the error appears after
  about a second of `Loading progress...`.
- Leaving Goals and coming back resets Progress date to today. The spec only defines this for a page reload.
- Editing or deleting a habit also refreshes progress, so an archived and then restored habit does not show stale data.
  This was not checked in the browser.
- `goal-progress-{habitId}` is on the `X of Y completed …` text, like the existing `goal-text-{habitId}`.
- The existing Week page runs Sunday–Saturday, while goal weeks run Monday–Sunday as the spec requires. The two
  views can therefore show different weeks for the same date.
- `baseline-app` left two temporary folders, `runs/baseline-app-5nzcOf` and `runs/baseline-app-562u6c`
  (app log and test database). They were not deleted.

## Changed files

New:

- `app/server/src/services/goalProgress.service.ts`
- `app/server/tests/goal-progress.test.ts`
- `app/client/src/hooks/useGoalProgress.ts`
- `app/client/src/components/goals/GoalProgressDisplay.tsx`

Modified:

- `app/server/src/controllers/goals.controller.ts`
- `app/server/src/routes/goals.routes.ts`
- `app/client/src/api/goals.ts`
- `app/client/src/api/queryKeys.ts`
- `app/client/src/hooks/useGoals.ts`
- `app/client/src/hooks/useEntries.ts`
- `app/client/src/hooks/useHabits.ts`
- `app/client/src/pages/GoalsPage.tsx`
- `app/client/src/types/index.ts`
- `app/client/src/utils/dates.ts`

RESULT: IMPLEMENTED
