# Tester report — SPEC-001 Habit Goals

- **Spec:** `specs/001-goals/spec.md` (spec id `001-goals`)
- **Test file created:** `app/server/tests/acceptance/001-goals.test.ts` (one file, black-box; only `api`, `auth`, `resetDb`, `createHabit` from `app/server/tests/support/helpers.ts` are imported; **no** imports from `app/server/src/`; `resetDb()` in `beforeEach`; tests are independent)
- **Run command:** `npm --prefix app/server run test:acceptance`

## Step 1: spec review

No **blocking gaps** found. Every API acceptance criterion (section 6, AC1–AC8) can be turned into a precise
expected result from sections 3–5 (status codes, `{ data, error }` envelope, `VALIDATION_ERROR` / `HABIT_NOT_FOUND` /
`GOAL_EXISTS` / `GOAL_NOT_FOUND` codes, `Goal` fields `id/habitId/period/targetCount/createdAt/updatedAt`,
`period ∈ {WEEKLY, MONTHLY}`, target ranges weekly 1–7 / monthly 1–31, `PUT` validation on the *resulting* goal,
`GET` includes archived habits' goals, `DELETE` → `{ data: { success: true }, error: null }`, JWT `requireAuth` → 401).
Non-blocking remarks are in section "Spec remarks" below.

## Step 2/3: what was written and how it ran

- Every test name is prefixed with its criterion number (`AC1:` … `AC8:`).
- All listed values are covered, including boundaries (weekly 1/7, monthly 1/31; invalid weekly 0/8/2.5/missing;
  invalid monthly 0/32; weekly + monthly 2.5; empty/not-a-whole-number target; invalid/missing period).
- Every assertion checks **status code** and relevant body fields (`data`, `data.*`, `error.code`, `error`/`data` nulls).
- **Run result (Step 3):** `npm --prefix app/server run test:acceptance` → **46 tests, 46 failed, 0 passed** in 1 file.
  Failure mode is missing feature only: `expected 404 to be 201/200/400/409/401`, or missing `{ data, error }` body —
  i.e. `/api/goals` endpoints don't exist yet (`POST/GET/PUT/DELETE /api/goals*` → 404 `Cannot ...`, and no 401 guard).
  **No syntax errors, no import errors, no test-code errors** (collection succeeded; every failure is an `AssertionError`
  on status/body). The only test file is the new acceptance file; no existing tests were touched.

## 1. Criterion → test names

All test names are inside `describe("SPEC-001 habit goals API")`. `it.each` rows are listed individually.

### AC1 — POST a valid weekly goal → 201; GET returns it

(describe `AC1: POST a valid weekly goal`)

| Criterion | Test names |
| --------- | ---------- |
| AC1 | `AC1: POST /api/goals with valid weekly goal returns 201 and the created Goal` |
| AC1 | `AC1: GET /api/goals returns the created weekly goal` |

### AC2 — target validation: 0 / 8 / 2.5 / missing (weekly) → 400; 0 / 32 (monthly) → 400; boundaries 1, 7, 31 → 201; empty or not a whole number → 400

(describe `AC2: targetCount validation`; `POST /api/goals`, `habitId` of an existing habit)

| Criterion | Test names |
| --------- | ---------- |
| AC2 weekly target 0 → 400 `VALIDATION_ERROR` | `AC2: POST with 'target 0 (weekly)' returns 400 VALIDATION_ERROR` |
| AC2 weekly target 8 → 400 | `AC2: POST with 'target 8 (weekly)' returns 400 VALIDATION_ERROR` |
| AC2 weekly target 2.5 → 400 | `AC2: POST with 'target 2.5 (weekly)' returns 400 VALIDATION_ERROR` |
| AC2 weekly target missing → 400 | `AC2: POST with 'target missing (weekly)' returns 400 VALIDATION_ERROR` |
| AC2 target empty → 400 (§3) | `AC2: POST with 'target empty string (weekly)' returns 400 VALIDATION_ERROR` |
| AC2 target not a whole number → 400 (§3) | `AC2: POST with 'target not a number (weekly)' returns 400 VALIDATION_ERROR` |
| AC2 weekly target null → 400 | `AC2: POST with 'target null (weekly)' returns 400 VALIDATION_ERROR` |
| AC2 monthly target 0 → 400 | `AC2: POST with 'target 0 (monthly)' returns 400 VALIDATION_ERROR` |
| AC2 monthly target 32 → 400 | `AC2: POST with 'target 32 (monthly)' returns 400 VALIDATION_ERROR` |
| AC2 monthly target 2.5 → 400 (whole number, §3) | `AC2: POST with target 2.5 on monthly returns 400 VALIDATION_ERROR` |
| AC2 weekly boundary 1 → 201 | `AC2: POST with 'weekly boundary 1' returns 201` |
| AC2 weekly boundary 7 → 201 | `AC2: POST with 'weekly boundary 7' returns 201` |
| AC2 monthly boundary 1 → 201 | `AC2: POST with 'monthly boundary 1' returns 201` |
| AC2 monthly boundary 31 → 201 | `AC2: POST with 'monthly boundary 31' returns 201` |
| AC2 invalid POST saves nothing | `AC2: invalid POST saves nothing` |

### AC3 — POST with invalid or missing period → 400 `VALIDATION_ERROR`

(describe `AC3: period validation`; `period` must be `"WEEKLY"` \| `"MONTHLY"`, §4)

| Criterion | Test names |
| --------- | ---------- |
| AC3 invalid period (`DAILY`) → 400 | `AC3: POST with invalid period returns 400 VALIDATION_ERROR` |
| AC3 empty-string period → 400 | `AC3: POST with empty-string period returns 400 VALIDATION_ERROR` |
| AC3 missing period → 400 | `AC3: POST with missing period returns 400 VALIDATION_ERROR` |
| AC3 non-string period → 400 | `AC3: POST with non-string period returns 400 VALIDATION_ERROR` |

### AC4 — POST non-existent habit → 404 `HABIT_NOT_FOUND`; habit already has goal → 409 `GOAL_EXISTS`; one goal per habit

(describe `AC4: habit existence and one goal per habit`)

| Criterion | Test names |
| --------- | ---------- |
| AC4 POST non-existent habit → 404 `HABIT_NOT_FOUND` | `AC4: POST for a non-existent habit returns 404 HABIT_NOT_FOUND` |
| AC4 POST habit that already has a goal → 409 `GOAL_EXISTS` (nothing overwritten) | `AC4: POST for a habit that already has a goal returns 409 GOAL_EXISTS` |
| AC4 one habit at most one goal; other habits unaffected (§1/§4) | `AC4: one habit has at most one goal; two habits can each have a goal` |

### AC5 — PUT changes period and/or target → 200; validation on resulting goal (`MONTHLY 20` + `{period:"WEEKLY"}` → 400); PUT unknown id → 404

(describe `AC5: PUT /api/goals/:id`; PUT body `{ period?, targetCount? }`)

| Criterion | Test names |
| --------- | ---------- |
| AC5 PUT target only → 200, period unchanged | `AC5: PUT changes targetCount only → 200, period unchanged` |
| AC5 PUT period only → 200, target unchanged | `AC5: PUT changes period only → 200, targetCount unchanged` |
| AC5 PUT period + target → 200, persisted | `AC5: PUT changes period and targetCount together → 200` |
| AC5 `{period:"WEEKLY"}` on `MONTHLY 20` → 400, unchanged | `AC5: PUT {period:'WEEKLY'} on MONTHLY 20 returns 400 VALIDATION_ERROR` |
| AC5 validation applies to resulting goal | `AC5: PUT validation applies to the resulting goal (period change makes target invalid)` |
| AC5 PUT targetCount 0 → 400 | `AC5: PUT with 'targetCount 0' returns 400 VALIDATION_ERROR` |
| AC5 PUT targetCount above range (32) → 400 | `AC5: PUT with 'targetCount above range' returns 400 VALIDATION_ERROR` |
| AC5 PUT targetCount 2.5 → 400 | `AC5: PUT with 'targetCount 2.5' returns 400 VALIDATION_ERROR` |
| AC5 PUT targetCount not a number → 400 | `AC5: PUT with 'targetCount not a number' returns 400 VALIDATION_ERROR` |
| AC5 PUT invalid period (`DAILY`) → 400 | `AC5: PUT with 'invalid period' returns 400 VALIDATION_ERROR` |

(PUT unknown id → 404 `GOAL_NOT_FOUND` is criterion AC6.)

### AC6 — DELETE → 200 `{success:true}`, goal gone; PUT or DELETE unknown id → 404 `GOAL_NOT_FOUND`

(describe `AC6: DELETE /api/goals/:id`)

| Criterion | Test names |
| --------- | ---------- |
| AC6 DELETE → 200 `{success:true}`, gone; can re-create goal | `AC6: DELETE returns 200 {success:true} and the goal is gone` |
| AC6 DELETE unknown id → 404 `GOAL_NOT_FOUND` | `AC6: DELETE unknown id returns 404 GOAL_NOT_FOUND` |
| AC6 PUT unknown id → 404 `GOAL_NOT_FOUND` | `AC6: PUT unknown id returns 404 GOAL_NOT_FOUND` |
| AC6 DELETE twice → second 404 | `AC6: DELETE twice → second call returns 404 GOAL_NOT_FOUND` |

### AC7 — deleting a habit removes its goal; archiving keeps it; GET returns goals of archived habits (§5)

(describe `AC7: habit deletion and archiving`; setup uses existing `DELETE /api/habits/:id`, `PUT /api/habits/:id` `{archived}`)

| Criterion | Test names |
| --------- | ---------- |
| AC7 deleting habit removes goal | `AC7: deleting a habit removes its goal` |
| AC7 archiving keeps goal; reappears after unarchiving | `AC7: archiving a habit keeps its goal; it reappears after unarchiving` |
| AC7 GET includes archived habits' goals | `AC7: GET /api/goals includes goals of archived habits` |

### AC8 — any goals endpoint without a token → 401

(describe `AC8: authentication required`; `GET` / `POST /api/goals`, `PUT` / `DELETE /api/goals/:id`)

| Criterion | Test names |
| --------- | ---------- |
| AC8 GET without token → 401 | `AC8: GET /api/goals without token returns 401` |
| AC8 POST without token → 401 | `AC8: POST /api/goals without token returns 401` |
| AC8 PUT without token → 401 | `AC8: PUT /api/goals/:id without token returns 401` |
| AC8 DELETE without token → 401 | `AC8: DELETE /api/goals/:id without token returns 401` |
| AC8 invalid token → 401 | `AC8: goals endpoints with invalid token return 401` |

## 2. Number of tests & run result

- **Total tests: 46** (AC1: 2 · AC2: 15 · AC3: 4 · AC4: 3 · AC5: 10 · AC6: 4 · AC7: 3 · AC8: 5).
- **Run result: `Test Files 1 failed (1)`, `Tests 46 failed (46)`, `0 passed`.** Expected pre-implementation: all new
  tests fail because the `/api/goals` feature is missing (e.g. 404 instead of 201; no `{ data, error }` body; no 401
  guard), **not** because of syntax or import errors. No test-code issues remained after verification.

## 3. Spec remarks (non-blocking)

1. **Error `message` text unspecified.** §3 gives exact **UI** messages, but for the API only the status + `error.code`
   are fixed (`VALIDATION_ERROR`, `HABIT_NOT_FOUND`, `GOAL_EXISTS`, `GOAL_NOT_FOUND`, and `UNAUTHORIZED` from the
   existing `requireAuth` middleware). Tests assert `error.code`, `data: null`, and status — not `error.message` text.
2. **401 error code.** AC8 requires status 401 only; existing `requireAuth` returns `error.code = "UNAUTHORIZED"`.
   Tests assert status 401 + `data: null` + truthy `error.code`, not a specific 401 code string.
3. **DELETE success shape.** §5 says `200 { success: true }`; combined with the global `{ data, error }` envelope,
   tests assert `data` equals `{ success: true }` (consistent with existing `DELETE /api/habits/:id`).
4. **PUT with empty body `{}`.** §5 marks `period`/`targetCount` optional and validation applies to the resulting
   goal, implying `{}` would return the unchanged goal 200; no acceptance criterion covers it, so it isn't tested.
5. **POST missing `habitId`.** Precedence between 400 `VALIDATION_ERROR` (body schema) and 404 `HABIT_NOT_FOUND`
   for an absent `habitId` isn't specified; only a *present but non-existent* `habitId` → 404 is tested (AC4).
6. **PUT unknown id + invalid body order.** Precedence between 400 and 404 `GOAL_NOT_FOUND` when both apply isn't
   specified; AC6 tests unknown id with a valid body, and AC5 tests invalid bodies on an existing id.
7. **`POST` for an archived habit.** Not restricted in §5 (habit exists); §1 says archiving keeps the goal. Not tested;
   AC7 creates the goal first and then archives.
8. **GET ordering.** §5 doesn't specify ordering of `GET /api/goals`; tests don't assert order. (UI ordering — same as
   Habits page — is §2/verifier scope, not API.)
9. **`Goal` timestamps.** `createdAt`/`updatedAt` exist per §4 model; tests assert `id`, `habitId`, `period`,
   `targetCount`, not timestamps. `habitId` uniqueness + `onDelete: Cascade` are covered behaviorally (AC4/AC7).
10. **Boundary list.** AC2 lists boundaries `1, 7, 31 → 201`. Weekly bounds are 1/7; monthly bounds 1/31 per §3; tests
    cover weekly 1, weekly 7, monthly 1, monthly 31. (Monthly `1` is implied by range 1–31.)
11. **Branch.** §7 names `feature/spec-001-goals`, but the run context says the current branch `opencode/spec-001-goals`
    supersedes it (`docs/INSTRUCTIONS.md`); tests are written on the checked-out branch. Nothing is committed (agents
    must not commit; the runner commits).
12. **UI scope.** §2/§3 UI behaviour (Goals page, nav, modal, `data-testid`s, `window.confirm`, `noValidate`, messages)
    and `data-testid`s are for the implementer/verifier (Playwright UI1–UI9); this tester only covers **API** criteria.
13. **Test infrastructure.** `resetDb()` already tolerates a missing `Goal` table; migration `add_goals` + `Goal` model
    (§4) and `Habit.goal` are implementer scope, not tester scope.

## Files written

- `app/server/tests/acceptance/001-goals.test.ts` (new; only file in `app/server/tests/acceptance/`; no other files changed)
