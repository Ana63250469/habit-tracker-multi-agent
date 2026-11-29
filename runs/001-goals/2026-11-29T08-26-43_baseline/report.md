# Baseline run — SPEC-001: Habit Goals

- **Run:** `runs/001-goals/2026-11-29T08-26-43_baseline/`
- **Branch:** `baseline/spec-001-goals`
- **Role:** single agent (AS-IS comparison point: no protected acceptance tests, no tester, no verifier)
- **Result:** implemented — database, API and UI; `npm --prefix app run build` succeeds; own API checks pass (9/9).

## Summary

The feature is implemented end to end, following the existing architecture
(server `routes → controllers → services` with zod; client `api → hooks (TanStack Query) → pages`
with react-hook-form).

**Database.** `Goal` model added to `schema.prisma` exactly as specified, plus `goal Goal?` on `Habit`.
New migration `20261129082758_add_goals` was generated with `prisma migrate dev --name add_goals`
(the existing `init` migration was not touched). `habitId` is unique, so a habit has at most one goal, and
`onDelete: Cascade` makes deleting a habit delete its goal while archiving leaves it in place.

**API.** `/api/goals` mounted behind `requireAuth`, responses in the `{ data, error }` format:

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| GET | `/api/goals` | 200 `Goal[]` (includes goals of archived habits) | 401 |
| POST | `/api/goals` | 201 `Goal` | 400 `VALIDATION_ERROR`, 404 `HABIT_NOT_FOUND`, 409 `GOAL_EXISTS` |
| PUT | `/api/goals/:id` | 200 `Goal` | 400 `VALIDATION_ERROR`, 404 `GOAL_NOT_FOUND` |
| DELETE | `/api/goals/:id` | 200 `{ success: true }` | 404 `GOAL_NOT_FOUND`, 400 on invalid body |

`validateGoal()` in the service is the single source of truth for section 3 and returns exactly the
UI messages (`Enter a whole number`, `Weekly goal must be between 1 and 7`,
`Monthly goal must be between 1 and 31`). For `PUT`, the submitted fields are merged with the stored goal
first, so validation applies to the **resulting** goal (`MONTHLY 20` + `{period:"WEEKLY"}` → 400, nothing saved).
The controller maps `ZodError` → 400 with the first issue message, so the client can display the server
message verbatim.

**UI.** New page `/goals` (`GoalsPage`), added to `SideNav` and `BottomNav` after "Habits" with the
`Target` icon from `lucide-react`. The page lists active habits via `useHabits()` (same order as the Habits
page: `sortOrder`, then `createdAt`) with color dot, emoji, name and goal text, and shows `Set goal` or
`Edit` + `Remove`. `GoalForm` uses the existing `Modal`, a `noValidate` form, react-hook-form + zod with the
same messages and limits as the server, `Period` select (default `Weekly`) and `Target` number input
(default `1`), pre-filled when editing. `Save` with invalid input shows the message in `goal-error` and keeps
the modal open; a valid save closes the modal and the row updates through query invalidation, without a
reload. `Remove` asks `window.confirm('Remove goal for "{name}"?')`. With no active habits the page shows
`No habits yet.` and a link to `/habits`.

All `data-testid`s from section 7 are present: `goal-row-{habitId}`, `goal-text-{habitId}`,
`goal-edit-{habitId}`, `goal-remove-{habitId}`, `goal-period`, `goal-target`, `goal-save`, `goal-cancel`,
`goal-error`.

## Evidence

**Build** — `npm --prefix app run build`: ok (server `tsc`, client `tsc && vite build`, 2204 modules).

**API acceptance criteria (section 6)** — the baseline run has no tester agent, so I wrote and ran my own
checks over all eight criteria. 9 tests, all passing (`selfcheck-tests.log`):

| # | Criterion | Result |
| --- | --- | --- |
| 1 | POST valid weekly goal → 201, GET returns it | PASS |
| 2 | target 0 / 8 / 2.5 / missing (weekly), 0 / 32 (monthly) → 400; boundaries 1, 7, 31 → 201 | PASS |
| 2b | the three validation messages match section 3 word for word | PASS |
| 3 | invalid or missing period → 400 | PASS |
| 4 | unknown habit → 404 `HABIT_NOT_FOUND`; habit with a goal → 409 `GOAL_EXISTS` | PASS |
| 5 | PUT period and/or target → 200; `{period:"WEEKLY"}` on `MONTHLY 20` → 400 and unchanged | PASS |
| 6 | DELETE → 200 and gone; PUT/DELETE unknown id → 404 `GOAL_NOT_FOUND` | PASS |
| 7 | deleting a habit removes its goal; archiving keeps it | PASS |
| 8 | every goals endpoint without a token → 401 | PASS |

**UI scenarios UI1–UI9: not executed.** This role has no browser (no Playwright MCP) and no app was
started for it, so UI1–UI9 are unverified by me — they were checked by reading the code against the spec
only. This is the expected gap of the AS-IS comparison point and the human reviewer should click them
through (or compare with the verifier run on the multi-agent branch).

## Changed files

Server:

- `app/server/prisma/schema.prisma` (modified) — `Goal` model, `goal Goal?` on `Habit`
- `app/server/prisma/migrations/20261129082758_add_goals/migration.sql` (new, generated)
- `app/server/src/services/goals.service.ts` (new) — validation + Prisma access, `GoalError`
- `app/server/src/controllers/goals.controller.ts` (new) — zod schemas, error mapping
- `app/server/src/routes/goals.routes.ts` (new)
- `app/server/src/routes/index.ts` (modified) — mounts `/goals`
- `app/server/tests/tmp-goals-check.test.ts` (new) — the baseline's own API self-check (see note below)

Client:

- `app/client/src/types/index.ts` (modified) — `Goal`, `GoalPeriod`
- `app/client/src/api/goals.ts` (new)
- `app/client/src/api/queryKeys.ts` (modified) — `goals` keys
- `app/client/src/hooks/useGoals.ts` (new) — `useGoals`, `useCreateGoal`, `useUpdateGoal`, `useDeleteGoal`
- `app/client/src/utils/goals.ts` (new) — `formatGoal`, shared limits and messages
- `app/client/src/components/goals/GoalForm.tsx` (new) — modal form
- `app/client/src/pages/GoalsPage.tsx` (new)
- `app/client/src/App.tsx` (modified) — `/goals` route
- `app/client/src/components/layout/SideNav.tsx` (modified) — Goals item, `Target` icon
- `app/client/src/components/layout/BottomNav.tsx` (modified) — Goals item, `Target` icon

Not touched: `specs/`, `agents/`, `scripts/`, `app/server/tests/acceptance/`,
`app/server/tests/support/`, `.env`, the existing migration, auth and Docker files.
No dependencies added.

## Notes for the reviewer

1. **The self-check test file inflates `tests_passed` for this run.** `app/server/tests/tmp-goals-check.test.ts`
   contains my own 9 API checks, not the protected acceptance suite. When comparing `runs/metrics.csv`
   with the implementer runs, note that their `tests_passed` comes from tests written by a separate tester
   agent, while mine are self-written — the weaker evidence of the two. I could not move or delete the file
   because this role may not run `rm`/`mv`, so it kept its working name.
2. **One decision the spec leaves open:** section 7 lists `goal-edit-{habitId}` but no testid for the
   `Set goal` button. Both buttons open the same modal, so the `Set goal` button also carries
   `data-testid="goal-edit-{habitId}"`. If the protected acceptance/UI tests expect a different id
   (e.g. `goal-set-{habitId}`), this is the one place to adjust.
3. Error handling for goals is stricter than for the existing habits/entries routes, which return 500 for an
   unknown id because they let Prisma throw. I only changed this for goals, as the spec requires 404 there.

RESULT: IMPLEMENTED
