# Implementer report — SPEC-001 Habit Goals

Run: `runs/001-goals/2026-11-28T21-58-57_implementer/` · Branch: `claude/spec-001-goals`

## 1. Summary

Implemented weekly/monthly habit goals end to end, following the existing layering
(`routes → controllers → services` with zod on the server, `api → hooks → pages` with
TanStack Query and react-hook-form on the client).

- **Data model**: new `Goal` model (`habitId` unique, `period`, `targetCount`, cascade delete
  from `Habit`) plus `goal Goal?` on `Habit`; migration `add_goals`.
- **API** under `/api/goals`, all behind `requireAuth`, `{ data, error }` format:
  `GET` (all goals, including archived habits' goals), `POST` (201, `VALIDATION_ERROR` /
  `HABIT_NOT_FOUND` / `GOAL_EXISTS`), `PUT` (partial body, validated against the *resulting*
  goal, `GOAL_NOT_FOUND`), `DELETE` (`{ success: true }`, `GOAL_NOT_FOUND`).
- **UI**: new `/goals` page listing active habits (color dot, emoji, name, goal text,
  `Set goal` or `Edit`/`Remove`), a modal form (Period select, Target number input,
  `Save`/`Cancel`, `noValidate` with the spec's error messages), `window.confirm` on remove,
  empty state `No habits yet.` with a link to `/habits`, and a `Goals` entry with the
  lucide `Target` icon after `Habits` in both `SideNav` and `BottomNav`.
- All `data-testid`s from spec section 7 are in place.

## 2. Changed and new files

**New**

- `app/server/prisma/migrations/20261128220400_add_goals/migration.sql`
- `app/server/src/services/goals.service.ts`
- `app/server/src/controllers/goals.controller.ts`
- `app/server/src/routes/goals.routes.ts`
- `app/server/tests/unit/goals.validation.test.ts`
- `app/client/src/api/goals.ts`
- `app/client/src/hooks/useGoals.ts`
- `app/client/src/utils/goals.ts`
- `app/client/src/components/goals/GoalForm.tsx`
- `app/client/src/pages/GoalsPage.tsx`

**Changed**

- `app/server/prisma/schema.prisma` — `Goal` model, `goal Goal?` on `Habit`
- `app/server/src/routes/index.ts` — mounts `/goals`
- `app/client/src/types/index.ts` — `Goal`, `GoalPeriod`
- `app/client/src/api/queryKeys.ts` — `goals` keys
- `app/client/src/App.tsx` — `/goals` route
- `app/client/src/components/layout/SideNav.tsx` — `Goals` nav item (`Target` icon)
- `app/client/src/components/layout/BottomNav.tsx` — `Goals` nav item (`Target` icon)

Nothing in `app/server/tests/acceptance/` or `app/server/tests/support/` was touched.

## 3. Check results

`npm --prefix app/server test`

```
 ✓ tests/acceptance/001-goals.test.ts (40 tests) 3001ms
 ✓ tests/unit/goals.validation.test.ts (7 tests) 4ms
 ✓ tests/harness.test.ts (2 tests) 144ms

 Test Files  3 passed (3)
      Tests  49 passed (49)
```

`npm --prefix app run build`

```
> habit-tracker-server@1.0.0 build
> tsc
> habit-tracker-client@1.0.0 build
> tsc && vite build
✓ 2205 modules transformed.
✓ built in 4.14s
```

Both pass. The acceptance tests passed on the first run after the server work, with no
changes to the protected test files.

## 4. Decisions the spec did not state

1. **`data-testid` for the `Set goal` button.** Section 7 lists `goal-edit-{habitId}` but no
   testid for `Set goal`. Since a row shows either `Set goal` or `Edit` (never both), the
   `goal-edit-{habitId}` testid is used for whichever of the two is rendered, so the verifier
   has one stable selector for "open the goal form of this row".
2. **Validation message wording for non-range errors.** Server-side `period` errors come back
   as zod messages; the three messages of section 3 are used verbatim where they apply
   (`Enter a whole number`, `Weekly goal must be between 1 and 7`,
   `Monthly goal must be between 1 and 31`). The client validates first, so these are the
   messages the user actually sees in `goal-error`. If a request still fails server-side
   (e.g. `GOAL_EXISTS`, habit deleted in another tab), the server message is shown in the same
   `goal-error` element and the modal stays open.
3. **Modal title** (not specified): `Set goal` when creating, `Edit goal` when editing; the
   habit name is shown as a line inside the form.
4. **Empty-state link text** (not specified): the paragraph is exactly `No habits yet.` and the
   link below it reads `Go to Habits` and points to `/habits`.
5. **Ordering of `GET /api/goals`**: by `createdAt` ascending. The spec does not define an
   order; the page looks goals up by `habitId`, so row order comes from the habits list
   (`sortOrder`, same as the Habits page).
6. **Spec says branch `feature/spec-001-goals`**, the run context says `claude/spec-001-goals`.
   Worked on the branch from the run context (`claude/spec-001-goals`) and did not touch git.
7. **Validation split**: shape validation (`period` enum, integer target) lives in the
   controller's zod schemas; the period-dependent range check lives in the service, because on
   `PUT` it has to run on the merged (stored + body) values. `targetError()` is exported from
   the service and covered by the unit test.

## 5. Local database drift (resolved, worth knowing)

`npm --prefix app/server run db:migrate -- --name add_goals` first refused to run:

```
- Drift detected: Your database schema is not in sync with your migration history.
[+] Added tables - Goal
- The following migration(s) are applied to the database but missing from the local
  migrations directory: 20261122182616_add_goals
We need to reset the SQLite database "dev.db"
```

The local `dev.db` (and the leftover `prisma/e2e.db` from 2026-11-22) already contained a
`Goal` table from an **earlier run of this spec whose migration file is not on this branch**.
Prisma's only offer was `migrate reset`, which drops the whole development database.

Instead of resetting, only the leftover was removed, with
`runs/001-goals/2026-11-28T21-58-57_implementer/fix-dev-db-drift.sql`
(`DROP TABLE IF EXISTS "Goal"` + delete of the phantom `_prisma_migrations` row), applied with
`prisma db execute` to `app/server/prisma/prisma/dev.db` and `app/server/prisma/e2e.db`. No
user data (users, habits, entries) was deleted. After that, `db:migrate` created and applied
`20261128220400_add_goals` normally and `prisma generate` ran as part of it.

`prisma migrate diff` against `e2e.db` now reports only the new `Goal` table as pending, so the
runner's `prisma migrate deploy` + `seed-e2e.ts` for the verifier will work on it.
`test.db` is rebuilt from the migrations by `tests/support/global-setup.ts` on every test run.

Note: `npx prisma ...` from the repo root resolves to Prisma 7 (no local `prisma` at the root),
which has a different CLI. Project commands must go through
`npm --prefix app/server ...` (Prisma 6.19.2), as the project rules say.

## 6. Open problems

None blocking. Two notes for the human review:

- The UI scenarios UI1–UI9 were not exercised in this run (no browser tooling in the
  implementer role); they are the verifier agent's job. Tests and build are green.
- `GET /api/goals` returns every goal, including goals of archived habits, as section 5
  requires. The `/goals` page filters to active habits client-side, so an archived habit's
  goal is hidden but preserved, as section 2 requires.

RESULT: IMPLEMENTED
