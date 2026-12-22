## Handoff to Implementer: SPEC-001 Habit Goals

**Decision:** The Tester reported `TESTS_WRITTEN`. The test run executed normally, with 36 failed, 0 passed and 0 skipped, and the 4 protected files are locked. This fits a feature that doesn't exist yet.

**Not verified:** I only had the summary, not the test files or failure output. Before coding, confirm that the tests fail because the goals feature is missing, not because of a setup or import error. If a test is broken or contradicts the spec, report it and don't work around it.

**Implement from `specs/001-goals/spec.md`:**
- **Data:** Add the `Goal` model and `goal Goal?` on `Habit`, with a new `add_goals` migration. Make no other model changes.
- **API:** Build GET, POST, PUT and DELETE for `/api/goals` behind `requireAuth`, using `{ data, error }` responses and the section 5 status and error codes. Follow `routes → controllers → services` with zod.
- **PUT validation:** Validate the resulting goal, so `MONTHLY 20` changed to `{ period: "WEEKLY" }` returns 400.
- **Client:** Add the `/goals` page, and put it after "Habits" in `SideNav` and `BottomNav` with the `Target` icon. Follow `api → hooks → pages`, with react-hook-form and `noValidate` for the modal form.
- **UI details:** Use the exact texts, validation messages and `data-testid`s from sections 2, 3 and 7. List active habits only, in Habits page order, and include the empty state.
- **Lifecycle:** Deleting a habit deletes its goal, while archiving keeps it.

**Constraints:**
- Do not modify `app/server/tests/acceptance/`, `app/server/tests/support/`, `specs/`, `agents/`, `scripts/`, `.env`, existing migrations, auth or Docker files.
- Do not add runtime dependencies, progress or streaks, or changes to the existing habit form.
- Stay on the current branch, `s4-spec-001-run`. The spec names `feature/spec-001-goals`, but agents must not switch branches, so the human should note this mismatch at PR time.
- Do not commit or push.

**Before finishing, run from the repo root:**
- `npm --prefix app/server run test:acceptance`
- `npm --prefix app/server test`
- `npm --prefix app run build`

Report the actual results. If the spec is unclear, stop and report the question.

**Run evidence:** I had no file-writing tool in this run, so I did not save a report to the run directory. This message is the only handoff record from me.

Completed run: runs/001-goals/2026-12-22T09-57-30_tester-f9ea7721-e0be-4210-88a5-d4d13c10020d

Specialist result: TESTS_WRITTEN

{
  "agent_execution": "ok",
  "protected_tests": "locked (4 files)",
  "tests_passed": 0,
  "tests_failed": 36,
  "tests_skipped": 0,
  "test_execution": "ok",
  "tests": "FAILED",
  "note": "All acceptance tests failed before implementation; review that they failed because the feature is missing."
}