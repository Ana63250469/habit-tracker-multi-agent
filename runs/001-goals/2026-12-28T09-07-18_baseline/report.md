# Baseline report: SPEC-001 Habit Goals

**Result: IMPLEMENTED.** Weekly and monthly goals work end to end: database, API and the new `/goals` page.

## Checks

| Check | Outcome |
| --- | --- |
| `npm --prefix app/server test` | 23 passed, 0 failed (21 new in `tests/goals.test.ts`, 2 existing harness tests) |
| `npm --prefix app run build` | Succeeds |
| UI1–UI9 with Playwright MCP | 9 of 9 PASS |

The new tests cover API acceptance criteria 1–8. They were written by the same agent as the code, so they are not
independent evidence. There is no `tests/acceptance/` suite in this run.

## UI scenarios

Run against the seeded app (`baseline-app`). Screenshots are in `screenshots/`.

| # | Observed | Result | Screenshot |
| --- | --- | --- | --- |
| UI1 | URL `/goals`; rows `Run`, `Read` with `No goal`; no `Old` | PASS | `UI1.png` |
| UI2 | Modal closed; `3 times per week`; `Edit` and `Remove` | PASS | `UI2.png` |
| UI3 | After reload, still `3 times per week` | PASS | `UI3.png` |
| UI4 | Form pre-filled with Weekly, 3 | PASS | `UI4.png` |
| UI5 | `12 times per month` | PASS | `UI5.png` |
| UI6 | `Weekly goal must be between 1 and 7`; modal stayed open | PASS | `UI6.png` |
| UI7 | `Read` still shows `No goal` | PASS | `UI7.png` |
| UI8 | Confirm text `Remove goal for "Run"?`; after OK, `No goal` | PASS | `UI8.png` |
| UI9 | Today, Week, Month and Habits opened and rendered; no console errors | PASS | `UI9-today.png`, `UI9-week.png`, `UI9-month.png`, `UI9-habits.png` |

UI9 opened each page and checked its content. It did not log entries or edit habits.

Also checked in the browser:

- form defaults (Weekly, 1) and the singular texts `1 time per week` / `1 time per month`;
- the messages for an empty target, 2.5, -1, monthly 0 and monthly 32;
- Cancel in the remove dialog keeps the goal;
- the mobile bottom navigation (`extra-mobile.png`);
- the empty state with its link to `/habits` (`extra-empty.png`, using a mocked empty habits response).

### Notes on the browser run

- The scenarios were run twice. The first script lost its return value when the confirm dialog opened, so goals were
  reset and the flow was repeated. The results and screenshots above are from the second run.
- The one console error (`Failed to load module script ... habits.ts`) was caused by the test: the first mock for the
  empty state also matched the source file. With the mock corrected, there were no errors.

## Implementation notes

- The server returns the section 3 messages in `error.message`, and the form also shows server errors.
- `PUT` validates the resulting goal, so `MONTHLY 20` changed to `WEEKLY` returns 400.
- A second goal for a habit is rejected through the unique constraint on `habitId` (409).
- `GET /api/goals` returns all goals, including those of archived habits. The page lists only active habits.
- After a failed save, changing the period re-checks the target.
- The migration was generated with `prisma migrate dev`. No dependencies were added.

## Changed files

New:

- `app/server/prisma/migrations/20261228090809_add_goals/migration.sql`
- `app/server/src/services/goals.service.ts`
- `app/server/src/controllers/goals.controller.ts`
- `app/server/src/routes/goals.routes.ts`
- `app/server/tests/goals.test.ts`
- `app/client/src/api/goals.ts`
- `app/client/src/hooks/useGoals.ts`
- `app/client/src/components/goals/GoalForm.tsx`
- `app/client/src/pages/GoalsPage.tsx`

Modified:

- `app/server/prisma/schema.prisma`
- `app/server/src/routes/index.ts`
- `app/client/src/App.tsx`
- `app/client/src/api/queryKeys.ts`
- `app/client/src/hooks/useHabits.ts` (deleting a habit also refreshes goals)
- `app/client/src/types/index.ts`
- `app/client/src/components/layout/SideNav.tsx`
- `app/client/src/components/layout/BottomNav.tsx`
