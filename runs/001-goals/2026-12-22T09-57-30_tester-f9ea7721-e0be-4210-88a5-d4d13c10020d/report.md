# Tester report: SPEC-001 Habit Goals

Test file: `app/server/tests/acceptance/001-goals.test.ts`

## 1. Criteria and tests

| Criterion | Tests | Count |
| --------- | ----- | ----- |
| AC1 | `GET returns an empty list when there are no goals`; `creates a weekly goal with 201 and GET returns it`; `GET returns the goals of all habits` | 3 |
| AC2 | `rejects {period} target {n} with 400`: WEEKLY 0, 8, 2.5, missing; MONTHLY 0, 32. `accepts {period} boundary target {n} with 201`: WEEKLY 1, 7; MONTHLY 1, 31 | 10 |
| AC3 | `rejects period {value} with 400`: `"DAILY"`, `"weekly"`, `""`, missing | 4 |
| AC4 | `rejects a non-existent habit with 404`; `rejects a second goal for the same habit with 409 and keeps the first` | 2 |
| AC5 | `PUT changes {target only, period only, period and target} with 200`; `PUT rejects {case} with 400 and keeps the goal`: period WEEKLY on MONTHLY 20, target 8 on WEEKLY 3, target 2.5 on WEEKLY 3, target 32 on MONTHLY 20, an invalid period | 8 |
| AC6 | `DELETE returns 200 and removes only that goal`; `PUT with an unknown id returns 404`; `DELETE with an unknown id returns 404` | 3 |
| AC7 | `deleting a habit removes its goal`; `archiving a habit keeps its goal` | 2 |
| AC8 | `GET / POST / PUT / DELETE without a token returns 401` | 4 |

Every test name is prefixed with its criterion number. Error cases check the status, `data: null`, `error.code`
and that `error.message` is a string.

## 2. Test run

Command: `npm --prefix app/server run test:acceptance`

**36 tests, 36 failed, 0 passed**, as expected before implementation. The failures are assertion errors caused by
the missing `/api/goals` endpoints: 404 instead of the expected status, or, where 404 is expected, an empty body
instead of the `{ data, error }` error. There were no syntax, import or setup errors.
The tests have not been run against a working implementation.

## 3. Spec remarks (non-blocking)

1. **Section 5, 401 code:** the spec gives no `error.code` for 401. The tests expect `UNAUTHORIZED`, which the
   existing `requireAuth` middleware returns and the spec requires using.
2. **Section 5, empty PUT body:** `PUT {}` is not defined (200 without changes, or 400). Not tested.
3. **Section 5, error precedence:** the result of an invalid body combined with an unknown habit or goal id is not
   defined. Not tested; the 404 tests use valid bodies.
4. **Section 5, order of `GET /api/goals`:** not defined. The tests accept any order.
5. **Section 5, DELETE row:** lists only 404, but 401 also applies according to the text above the table and AC8. Tested as 401.
6. **Section 7, branch:** the spec names `feature/spec-001-goals`; this run uses `s4-spec-001-run`, as noted in the handoff.
