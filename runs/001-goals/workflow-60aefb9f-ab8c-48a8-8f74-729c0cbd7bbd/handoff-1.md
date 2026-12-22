**Handoff to Tester: SPEC-001 Habit Goals (`001-goals`)**

The spec is approved and clear enough to test, so acceptance testing can start.

**Intent:** Each habit can have at most one goal, a weekly target (1–7) or a monthly target (1–31). Users can set, edit and remove it. Progress and streaks are out of scope.

**Your task:** Write the API acceptance tests in `app/server/tests/acceptance/001-goals.test.ts`, using vitest, supertest and the existing helpers in `app/server/tests/support/`. Do not edit those helpers. Cover all eight API criteria in section 6:

1. POST a valid weekly goal → 201, and GET returns it.
2. Weekly targets 0, 8, 2.5 or missing → 400, and monthly targets 0 or 32 → 400. Boundaries 1, 7 and 31 → 201.
3. Invalid or missing period → 400.
4. Non-existent habit → 404 `HABIT_NOT_FOUND`. Habit that already has a goal → 409 `GOAL_EXISTS`.
5. PUT changes period and/or target → 200. PUT `{ period: "WEEKLY" }` on `MONTHLY 20` → 400, because validation applies to the resulting goal.
6. DELETE → 200 `{ success: true }`, and the goal is gone. PUT or DELETE with an unknown id → 404 `GOAL_NOT_FOUND`.
7. Deleting a habit removes its goal. Archiving a habit keeps it, and GET still returns it.
8. Every goals endpoint without a token → 401.

Also check the `{ data, error }` response format and the section 5 error codes, including `VALIDATION_ERROR` for the 400 cases.

**Constraints:**
- Do not implement the feature. The tests should fail because goals do not exist yet, not because of setup or syntax errors.
- UI1–UI9 belong to the Verifier.
- The spec names branch `feature/spec-001-goals`, but this run uses `s4-spec-001-run`. Stay on the current branch, since agents must not switch branches. The human can address the naming at PR review.
- If a requirement is unclear, report the question instead of guessing.

**Evidence note:** I had no file tools in this session, so I did not write a report to the run directory or inspect the repository. This handoff is based only on the supplied spec and context.

The human approved this spec and started the workflow.