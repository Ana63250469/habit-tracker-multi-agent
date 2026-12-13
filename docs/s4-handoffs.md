# S4 handoff design

A human approves the spec and starts the workflow once. Tester, Implementer, and Verifier run in order on a feature branch. The workflow prepares a PR with evidence when the required checks pass. A human reviews the PR and decides whether to merge.

The Orchestrator is the fourth agent. It reads the results from the Tester, Implementer, and Verifier, then chooses the next action from the options available at that stage. For example, after a failed UI check, it decides what feedback the Implementer needs. If the evidence is unclear or the spec needs a decision, it asks a human. The existing runner (`scripts/agent.mjs`) launches each specialist and collects its results. Code enforces the required checks and retry limits, and a human decides whether to merge the PR.

## Handoffs

| Stage and outcome | Next action | Evidence passed on |
| --- | --- | --- |
| Tester writes acceptance tests and the runner confirms the tests ran with a valid report, no skips, and a lock for the protected files. On a new feature, expected failures are attributable to missing functionality. | Start the Implementer. | Approved spec revision, locked tests and checksum, test results, and Tester report. |
| Tester asks a spec question or reports a blocker. | Pause for a human. If the spec changes, restart from Tester with the approved revision. | Question or blocker, current revision, and run evidence. |
| Implementer produces a working build and passes the tests with the original lock intact. | Start the Verifier against this implementation. | Spec, implementation revision, test and build results, and the list of UI scenarios. |
| Implementer has an ordinary test/build failure and the lock is intact. | Retry the Implementer within the rework limit and pass along the failing checks. | Failed test names or build error, current revision, and run report. |
| Protected tests change during implementation. | Reject the attempt and pause for human review. Keep the approved lock for comparison. | Checksum mismatch, changed paths if available, and attempt evidence. |
| Verifier records a reproducible UI failure with evidence. | Return to the Implementer with the Verifier report. After a fix, recheck tests and build, then run the Verifier again. | UI ID, expected and observed behaviour, and screenshot path. Use the runner's existing `--feedback <file>` option when launching the Implementer. |
| A tool times out, a required result is missing, or evidence is invalid. | Retry the same stage only if the failure is recoverable and a retry is safe. Pause for a human if the retry fails or the working state needs inspection. | Stage, error, evidence available, and recovery attempts. |
| Verifier passes every required scenario with evidence for the implementation under review. | Prepare the PR and mark the run as awaiting human review. | Spec and implementation revisions, test/build results, UI outcomes and screenshots, metrics, and any prior failures. |
| Human requests changes. | Send the review feedback to the Implementer and repeat the checks. A change to the spec returns the workflow to Tester. | Review comments, affected criteria, and existing PR link. |
| Human approves. | The human decides whether to merge. | Review decision and PR link. |

For a first version, allow one safe retry for a technical failure and two implementation rework attempts per run. These are proposed limits. Once a limit is reached, preserve the evidence and ask for human input. A partially completed stage should be inspected before retrying if repeating it could discard changes or duplicate an action.

## Saved run state

Keep one record with the spec revision, feature branch, implementation revision, current stage, completed stage results, retry counts, and evidence paths. Save it after each stage. When the PR is prepared, save its link so resuming a run can reuse it.

## Cases to test with mock results

These are proposed checks for the coordinator. They can run with sample results and no model access.

| Given | Expected |
| --- | --- |
| Tester reports a spec question. | The workflow pauses before the Implementer starts. |
| Tester returns an invalid test report or skipped tests. | The workflow does not start the Implementer. |
| Implementer reports success but the protected-test checksum changed. | The attempt is rejected before the Verifier starts. |
| Verifier reports UI6 failed with expected and observed results and a screenshot. | The workflow schedules the Implementer and includes UI6 evidence in the feedback. It runs tests, build, and the full UI check again after a fix. |
| Verifier times out or has missing evidence. | The workflow treats the result as incomplete and follows the technical retry path. |
| The rework limit has been used up. | The workflow pauses with the latest failure and the run history. |
| All checks pass against the same implementation revision. | The workflow prepares the PR and waits for human approval. |
| The workflow resumes after the PR was created. | It reuses the existing PR. |
