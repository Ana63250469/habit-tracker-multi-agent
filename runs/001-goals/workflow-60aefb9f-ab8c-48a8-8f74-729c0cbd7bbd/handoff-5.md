**Handoff to Verifier: SPEC-001 Habit Goals**

The Implementer reported `IMPLEMENTED`, and the runner's checks support moving on to verification:

- Tests: 38 passed, 0 failed, 0 skipped
- Build: ok
- Protected acceptance tests: unchanged
- Source run: `runs/001-goals/2026-12-22T09-58-40_implementer-b1f1031e-204f-4600-8aa9-ed53a300d79a`

This evidence covers the API and the build. The UI has not been verified yet.

**What to verify**

Run UI1–UI9 from section 6 of `specs/001-goals/spec.md` with Playwright MCP, using the seed data (`test` / `test1234`; `Run` and `Read` active, `Old` archived, no goals). Run them in order, because later scenarios depend on earlier state. Save a screenshot and record PASS or FAIL for each one.

Pay particular attention to:

- **UI1:** `Goals` comes after "Habits" in the navigation, and archived `Old` is not listed.
- **UI2, UI5, UI8:** rows update immediately, without a page reload. The goal text matches the spec exactly.
- **UI4:** the edit form is pre-filled with the current goal.
- **UI6–UI7:** the exact error `Weekly goal must be between 1 and 7` appears, the modal stays open, and nothing is saved after `Cancel`.
- **UI8:** the confirm dialog reads `Remove goal for "Run"?`.
- **UI9:** Today, Week, Month and Habits work as before, with no console errors.

Also check that the `data-testid`s listed in section 7 are present.

Report observed behaviour against the spec, and do not modify the implementation, spec or tests. For any failure, include the scenario number, expected and actual results, and the screenshot so the Implementer can act on it. If the spec is unclear, report a question instead of guessing.

**Note:** I made this decision from the supplied runner evidence. I had no file access in this session, so I did not inspect the code and wrote no report to the run directory.

Completed run: runs/001-goals/2026-12-22T09-58-40_implementer-b1f1031e-204f-4600-8aa9-ed53a300d79a

Specialist result: IMPLEMENTED

{
  "agent_execution": "ok",
  "protected_tests": "unchanged",
  "tests_passed": 38,
  "tests_failed": 0,
  "tests_skipped": 0,
  "test_execution": "ok",
  "tests": "ok",
  "build": "ok"
}