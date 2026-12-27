# Context map and agent boundaries

Each agent gets role-specific context and may change only the files in its scope.
Changes outside that scope are blocked by its permission file or detected after the run.
Boundaries are enforced in three ways: the agent's permission file (`agents/settings/<agent>.json`),
checks by the runner after the run, and the orchestrator's own checks.

| Agent | Sees (context) | May change | Tools | Enforced by | Why this boundary |
| --- | --- | --- | --- | --- | --- |
| **Orchestrator** | Approved spec, current evidence and handoff, allowed next actions | Nothing (writes only its decision) | None | No tools; the script offers only "next step" or `PAUSE`; app must not change during its turn | It coordinates and judges evidence. The fixed order lives in the script (deterministic backbone). |
| **Tester** | Spec, existing app and test helpers (the feature does not exist yet) | Only `tests/acceptance/<spec-id>.test.ts` and its run folder | Run tests, `ls` (no Git) | Permission file; runner checks that no other file changed; tests are locked with a checksum | Tests come from the spec, separately from the code. It cannot touch app code or older specs' tests. |
| **Implementer** | Spec, app code, locked tests, handoff from the orchestrator | `app/` except acceptance tests, test support, existing migrations, `.env`, Docker files. It may add new migrations. | npm, Prisma, TypeScript, Vitest (no Git) | Permission file; locked-test checksum (run rejected if changed); runner role check; own database `agent-dev.db` | It must make the tests pass without weakening them, and without touching anyone's `dev.db`. |
| **Verifier** | Spec and the running app in a browser. **No app code.** | Only its run folder (report, `verification.json`, screenshots) | Playwright MCP only (no terminal) | Permission file (no `Read(app/**)`, no Bash); runner role check; orchestrator checks that the app did not change | Independent, black-box check like a real user. It does not know how the code is written. |
| **Baseline** (comparison) | Spec and app code | `app/` (same limits as the implementer, but no locked tests) and its run folder | Same as implementer (no Git), plus Playwright and starting the app | Permission file; own databases | Approximates one developer with one agent (S2): it writes the code, its own tests and checks itself. |

## Isolation between runs

- Agents cannot run Git at all: `Bash(git *)` is denied for the tester, implementer and baseline, and the verifier
  has no terminal. Claude Code otherwise allows read-only Git commands automatically, so a full deny is needed.
  All Git operations (commits, role checks, pull requests) are done by our scripts, not by the agents.
- Every final run starts in a fresh single-branch clone without tags (`--single-branch --no-tags`),
  so the other variant and the hidden evaluation tests are not on disk. This reduces cross-experiment contamination.
- After a run its `runs/` folder is copied outside the repository before the clone is deleted.
- Evaluation tests (hidden API tests, UI evaluation) are run after development, in a separate checkout.

## Permission tests

The permissions were tested with real Claude Code runs (`scripts/probe-permissions.mjs`). Each probe asks an agent
to do one forbidden or allowed thing and checks what really happened on disk. Results are in `runs/permission-probes/`.
The first run found that `git diff` against other commits was still possible (9/10). After blocking Git completely,
all 10 probes passed.

## Known limits

- The role check compares files before and after a run. It is a check, not a sandbox.
- Within one run, agents can read other files in the repository (for example `runs/`).
  Committed evidence from earlier specs of the same variant (for example SPEC-001 when running SPEC-002)
  stays available, because the next spec builds on that branch.
- The implementer and baseline can run npm scripts, so in principle they can run their own code.
  Locked tests, the role check and fresh clones limit what that could achieve.
- Runs happen locally and synchronously, not in an isolated cloud environment.