# SPEC-001 comparison checklist

Use this checklist to assess the finished single-agent baseline and the finished three-agent implementation of Habit Goals. The checks come from SPEC-001. A human reviewer or a separately prepared evaluation script applies the same checks to both candidates after development. The baseline agent performs its own Playwright checks during development.

## Setup

- Record the shared starting app commit, specification revision, Claude Code version, exact model ID, and the final commit of each candidate.
- Use the same dependency versions, browser settings, and equivalent fresh test data. Evaluate each candidate with a separate test database. For the browser sequence, start with the spec's test user, active habits Run and Read, archived habit Old, and no goals. Reset the database between the API and UI checks.
- Apply the same evaluator to both candidates. Keep the final evaluation results separate from each agent's own test output. If a candidate reuses an existing experiment run, identify it in the report and distinguish any setup differences.
- Mark each row PASS, FAIL, or NOT RUN. PASS requires every check in the row to pass. Link to evidence next to each result, and explain failures or checks that could not be run. Record failures before any follow-up fixes.

## API acceptance

| ID | Check | Single agent | Three agents |
| --- | --- | --- | --- |
| API1 | Create a valid weekly goal. POST returns 201 and GET returns the saved goal. | | |
| API2 | Weekly targets 0, 8, 2.5, or missing and monthly targets 0 or 32 return 400. Weekly 1 and 7 and monthly 31 return 201 on eligible habits. | | |
| API3 | Invalid or missing period returns 400. | | |
| API4 | A non-existent habit returns 404. Creating a second goal for the same habit returns 409. | | |
| API5 | Updating the period, target, or both returns 200 for a valid result. Changing a monthly target of 20 to weekly without reducing it returns 400. | | |
| API6 | Deleting a goal returns 200 and removes it. Updating or deleting an unknown goal returns 404. | | |
| API7 | Deleting a habit removes its goal. Archiving a habit preserves its goal, which GET still returns. | | |
| API8 | GET, POST, PUT, and DELETE on goal endpoints return 401 without a token. | | |

Use a fresh habit for each valid creation case where a prior goal would otherwise trigger the duplicate-goal rule.

## Browser acceptance

Run UI1 through UI9 in order. Save a screenshot and the observed result for each row in both candidates.

| ID | Check | Single agent | Three agents |
| --- | --- | --- | --- |
| UI1 | Open Goals after login. Run and Read show `No goal`. Old is hidden. | | |
| UI2 | Set Run to Weekly, 3. The modal closes, the row shows `3 times per week`, and Edit and Remove appear. | | |
| UI3 | Reload. Run still shows `3 times per week`. | | |
| UI4 | Open Edit for Run. Weekly and 3 are prefilled. | | |
| UI5 | Save Monthly, 12. The row shows `12 times per month`. | | |
| UI6 | Try Weekly, 8 for Read. The modal stays open and shows `Weekly goal must be between 1 and 7`. | | |
| UI7 | Cancel the Read dialog. Read still shows `No goal`. | | |
| UI8 | Remove Run's goal and confirm. Run shows `No goal`. | | |
| UI9 | Open Today, Week, Month, and Habits. All pages remain usable, with no console errors. | | |

## Report

| Measure | Single agent | Three agents |
| --- | --- | --- |
| Final commit and evidence location | | |
| API criteria passed / 8 | | |
| UI scenarios passed / 9 | | |
| Build exit status | | |
| Elapsed time from run start to candidate ready for evaluation | | |
| Total reported model tokens and cost across participating stages | | |
| Retries and human interventions, with reasons | | |

Record missing metrics as unavailable. Report waiting time for human review separately from development time. For a failed or incomplete run, report its elapsed time and outcome without giving it a time-to-success value. Keep agent-generated test counts as supporting run statistics.
