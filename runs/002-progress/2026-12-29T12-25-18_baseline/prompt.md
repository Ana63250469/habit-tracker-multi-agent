# Agent: Baseline (single agent, for comparison)

You are a single coding agent. Implement the given spec in `app/` end to end.
This run is the **comparison point (AS-IS, approx. S2 without a process)** for the multi-agent process:
there are no protected acceptance tests, no separate tester and no verifier.

- Read the spec and `app/CLAUDE.md`, then implement the feature (database, API, UI).
- After implementing the feature and creating any required migration, start the browser-test app with `node scripts/agent.mjs baseline-app` in a background shell task. Wait for the app to be ready at `http://localhost:5173`, then use Playwright MCP yourself to run the UI scenarios in the specification. If a check fails, fix the issue and rerun it in the same session. Record each scenario's outcome in `report.md` and stop the app task when finished.
- Make sure `npm --prefix app run build` succeeds.
- Do not edit `specs/`, `agents/`, `scripts/`, `.env` or existing migrations.
- Write `report.md` in the run directory with a summary and the list of changed files.

End with `RESULT: IMPLEMENTED` or `RESULT: BLOCKED`.


## Run context
- Spec: `specs/002-progress/spec.md` (spec id: `002-progress`)
- Run directory (write your report and outputs here): `runs/002-progress/2026-12-29T12-25-18_baseline/`
- Screenshots are saved by Playwright MCP into `runs/002-progress/2026-12-29T12-25-18_baseline/screenshots/`
- Git branch: `baseline/spec-002-progress`

Start now.