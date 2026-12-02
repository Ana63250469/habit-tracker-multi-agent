# Tester report — SPEC-001 (Habit Goals)

- **Spec:** `specs/001-goals/spec.md`
- **Test file written:** `app/server/tests/acceptance/001-goals.test.ts` (only file created outside this run directory)
- **Branch:** `claude/spec-001-goals`
- **Spec review:** no blocking gaps found — every API acceptance criterion in §6 names a definite
  status code, and §5 names the error code for each failure case. Tests written.

## 1. Criterion → test names

| Criterion | Test names (all prefixed with the criterion number) |
| --------- | --------------------------------------------------- |
| **AC1** POST a valid weekly goal → 201; GET returns it | `AC1: POST a valid weekly goal returns 201 and the created goal`<br>`AC1: GET /api/goals returns the goal that was created` |
| **AC2** target 0 / 8 / 2.5 / missing (weekly), 0 / 32 (monthly) → 400; boundaries 1, 7, 31 → 201 | `AC2: rejects weekly target 0 with 400 VALIDATION_ERROR`<br>`AC2: rejects weekly target 8 with 400 VALIDATION_ERROR`<br>`AC2: rejects weekly target 2.5 with 400 VALIDATION_ERROR`<br>`AC2: rejects monthly target 0 with 400 VALIDATION_ERROR`<br>`AC2: rejects monthly target 32 with 400 VALIDATION_ERROR`<br>`AC2: rejects a missing target (weekly) with 400 VALIDATION_ERROR`<br>`AC2: rejects an invalid target without saving anything`<br>`AC2: accepts boundary weekly target 1 with 201`<br>`AC2: accepts boundary weekly target 7 with 201`<br>`AC2: accepts boundary monthly target 1 with 201`<br>`AC2: accepts boundary monthly target 31 with 201` |
| **AC3** invalid or missing period → 400 | `AC3: rejects an invalid period with 400 VALIDATION_ERROR`<br>`AC3: rejects a missing period with 400 VALIDATION_ERROR` |
| **AC4** unknown habit → 404 `HABIT_NOT_FOUND`; habit already has a goal → 409 `GOAL_EXISTS` | `AC4: POST for a non-existent habit returns 404 HABIT_NOT_FOUND`<br>`AC4: POST for a habit that already has a goal returns 409 GOAL_EXISTS`<br>`AC4: a rejected duplicate leaves the existing goal unchanged` |
| **AC5** PUT period and/or target → 200; PUT `{period:"WEEKLY"}` on `MONTHLY 20` → 400 | `AC5: PUT changing only the target returns 200 with the new target`<br>`AC5: PUT changing only the period returns 200 with the new period`<br>`AC5: PUT changing period and target returns 200 and is persisted`<br>`AC5: PUT {period: "WEEKLY"} on a MONTHLY 20 goal returns 400 VALIDATION_ERROR`<br>`AC5: a rejected PUT {period: "WEEKLY"} leaves the MONTHLY 20 goal unchanged`<br>`AC5: PUT with an out-of-range target for the resulting period returns 400 VALIDATION_ERROR`<br>`AC5: PUT with an invalid period returns 400 VALIDATION_ERROR`<br>`AC5: PUT MONTHLY 20 together with a valid weekly target returns 200` |
| **AC6** DELETE → 200 and the goal is gone; PUT/DELETE unknown id → 404 `GOAL_NOT_FOUND` | `AC6: DELETE returns 200 { success: true } and the goal is gone`<br>`AC6: DELETE only removes the goal, not the habit`<br>`AC6: PUT an unknown goal id returns 404 GOAL_NOT_FOUND`<br>`AC6: DELETE an unknown goal id returns 404 GOAL_NOT_FOUND`<br>`AC6: DELETE an already deleted goal returns 404 GOAL_NOT_FOUND` |
| **AC7** deleting a habit removes its goal; archiving keeps it | `AC7: deleting a habit removes its goal`<br>`AC7: deleting one habit keeps the goals of other habits`<br>`AC7: archiving a habit keeps its goal and GET still returns it`<br>`AC7: the goal is still there after unarchiving the habit` |
| **AC8** any goals endpoint without a token → 401 | `AC8: GET /api/goals without a token returns 401`<br>`AC8: POST /api/goals without a token returns 401`<br>`AC8: PUT /api/goals/:id without a token returns 401`<br>`AC8: DELETE /api/goals/:id without a token returns 401`<br>`AC8: POST /api/goals with an invalid token returns 401` |

Every test asserts the status code **and** the relevant body fields (`data` / `error.code`).
All setup goes through the HTTP API (`createHabit()` plus `POST /api/goals`); `resetDb()` runs in
`beforeEach`, so the tests are independent and order-free. Nothing is imported from `app/server/src/`.

## 2. Number of tests and run result

- **40 tests** in 1 file.
- Command: `npm --prefix app/server run test:acceptance`
- Result: **40 failed, 0 passed** — as expected for test-first, because `/api/goals` does not exist yet.
- The file transforms and collects without errors; all failures are feature failures, not test-code errors:

| Failure reason | Count |
| -------------- | ----- |
| `expected 404 to be 201` (route missing) | 5 |
| `expected 404 to be 400` (route missing) | 8 |
| `expected 404 to be 401` (route missing) | 3 |
| `expected 404 to be 200` (route missing) | 1 |
| `goal setup failed: 404 {}` (fixture needs `POST /api/goals`) | 20 |
| `expected undefined to be null` (Express default 404 has an empty body, so there is no `{ data, error }`) | 3 |

Raw output: `test-output.txt` in this run directory.

## 3. Spec remarks (non-blocking)

These did not block writing the tests; none of them is covered by an acceptance criterion, so no
test depends on the answer. Worth deciding before implementation so the API stays predictable:

1. **§5 (PUT), empty body.** `PUT /api/goals/:id` with `{}` is undefined: both fields are optional,
   so it could be a 200 no-op or a 400. *Suggested fix:* state one (200 returning the unchanged goal
   seems more consistent with the optional-field table).
2. **§5 (POST), error precedence.** When a POST has both an unknown `habitId` and an invalid target,
   it is undefined whether the answer is 404 `HABIT_NOT_FOUND` or 400 `VALIDATION_ERROR`.
   *Suggested fix:* say that body validation runs first (400 wins), as it does for the existing habits routes.
3. **§5 (POST), missing `habitId`.** The error table lists 404 for a non-existent habit but says nothing
   about an absent `habitId`. *Suggested fix:* name it explicitly as 400 `VALIDATION_ERROR`.
4. **§5, 401 error code.** No code is given for the 401 case. The existing `requireAuth` middleware
   returns `UNAUTHORIZED`, so the AC8 tests assert only the status plus a non-null `error`.
   *Suggested fix:* document `UNAUTHORIZED` in the table.
5. **§5 (GET), ordering.** The order of `Goal[]` is unspecified. The tests never rely on it.
   *Suggested fix:* define an order (e.g. by the habit's `sortOrder`) if the UI will ever show the list unsorted.
6. **§4/§5, response shape.** Which `Goal` fields are serialised is not spelled out. The tests assert only
   `id`, `habitId`, `period` and `targetCount`, and tolerate extra fields such as the timestamps.
7. **§3 vs §5.** The validation messages in §3 are UI messages; the spec does not require the server's
   `error.message` to match them. The tests therefore assert `error.code` only.

RESULT: TESTS_WRITTEN
