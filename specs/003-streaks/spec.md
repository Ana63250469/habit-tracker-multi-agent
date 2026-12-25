# SPEC-003: Goal Streaks

**Status:** Draft · **App:** `app/` (React + Express + Prisma/SQLite)  
**Depends on:** SPEC-001 Habit Goals and SPEC-002 Goal Progress

## 1. Goal

On the existing Goals page, show how many consecutive weeks or months each active habit has met its goal. Calculate the streak as of the period containing the selected Progress date.

For example, if Run met its weekly goal in the last two weeks, it shows a streak of 2 weeks. If this week reaches the goal too, the streak becomes 3 weeks. If this week is still below target, the streak remains 2 weeks. If the user selects next week and this week was missed, the streak is 0.

## 2. Behaviour

For every active habit with a goal, show one line alongside its existing progress:

- Weekly: `Streak: {n} weeks` or `Streak: 1 week`.
- Monthly: `Streak: {n} months` or `Streak: 1 month`.
- Display zero explicitly as `Streak: 0 weeks` or `Streak: 0 months`.
- Habits without goals have no streak label. Archived habits remain hidden.

Use the existing Progress date input, loading, error, and retry behaviour from SPEC-002. Streak and progress values update together when a date, goal, habit status, or entry changes. On invalid input or while loading, hide the streak with the progress values. Keep the existing goal controls available when fetching fails.

## 3. Counting rules

Use the SPEC-002 period and entry rules. Weeks run Monday through Sunday. Months run from the first through the last calendar day. Use `HabitEntry.date` as a calendar date. Each entry counts once, including multiple entries on the same day. Entries before the goal was created can count.

For each goal:

1. Let P be the week or month containing the selected Progress date. Use the goal's current period and target.
2. Count the entries in the entire period P. Entries after the selected date contribute if they are in P, matching SPEC-002. Ignore every period after P.
3. If P meets the target, start the streak at P. Otherwise start at the immediately preceding period. The selected period is the only period that may be skipped.
4. Count consecutive periods meeting the target, moving backward. Stop at the first period below target, even if an earlier period met it. Stop at the supported calendar boundary if there is no preceding supported period. Return zero if the starting period misses the target or does not exist.

Apply the current target to all periods checked. For example, increasing a weekly target from 1 to 2 can shorten the streak when past weeks had one entry. Changing a goal from weekly to monthly recalculates the streak using calendar months.

| Entries per period, oldest to selected | Target | Streak |
| --- | --- | --- |
| 0, 3, 3, 2 | 3 | 2 because the selected period is below target and the two immediately preceding periods met it |
| 0, 3, 3, 3 | 3 | 3 because the selected period also met the target |
| 3, 0, 3 | 3 | 1 because the missed period breaks the streak |
| 3, 0, 2 | 3 | 0 because the immediately preceding period missed the target |

## 4. Data and API

Use the existing `Goal`, `Habit`, and `HabitEntry` models. Calculate the streak when progress is requested. No schema changes or database migrations are required.

Extend `GET /api/goals/progress?date=YYYY-MM-DD` with one field on each existing progress item:

- `streakCount` is a non-negative integer.
- The existing `period` field determines whether the count represents weeks or months.

For example, when a weekly goal has two successful prior weeks and is below target in the selected week, its existing progress item also includes `"streakCount": 2`. Preserve the existing status codes, date validation, authentication, ordering, inclusion rules, and progress fields. An empty result is still `{ "data": [], "error": null }`.

## 5. Acceptance criteria

### API

The Tester creates `app/server/tests/acceptance/003-streaks.test.ts` with Vitest, Supertest, and the existing test database helpers. Create the fixtures through the existing APIs and use fixed dates. Prefix test names with the criterion ID.

| AC | Required checks |
| --- | --- |
| AC1 | With weekly target 3 and a reference date of `2026-11-24`, three entries in each of the preceding two weeks and two entries in the selected week give a streak of 2. Add a third entry dated `2026-11-29` and the streak becomes 3. Confirm that the existing progress count is also 3. |
| AC2 | A successful selected week immediately following a missed week gives a streak of 1, even if an earlier week succeeded. With both the selected week and the immediately preceding week below target, the streak is 0. |
| AC3 | For a monthly target of 1 and reference date `2028-03-01`, entries on `2028-01-31` and `2028-02-29` give a streak of 2 when March is empty. Add an entry on `2028-03-31` and the streak becomes 3. |
| AC4 | For weekly target 1 and reference date `2027-01-01`, entries on `2026-12-27` and `2027-01-03` give a streak of 2. An entry on `2027-01-04` does not contribute to that result. |
| AC5 | Two entries on the same date can meet a target of 2. Entries from before the goal was created count. A different habit's entries do not contribute, and an active goal with no entries has a streak of 0. |
| AC6 | Deleting an entry that made a period meet the target can shorten the streak. Editing only notes or time leaves it unchanged. Editing the target or switching from weekly to monthly recalculates the streak. |
| AC7 | Archived habits and habits without goals are absent. Unarchiving restores the result. Unauthenticated requests and invalid dates retain the SPEC-002 behaviour. |

Run SPEC-001 and SPEC-002 tests as regression checks. Report those separately from the SPEC-003 tests. Before implementation, the checks for the new field should fail because it is missing. Existing behaviour such as authentication may already pass.

### UI

Use the existing fresh browser-test seed with user `test`, active habits `Run` and `Read`, archived habit `Old`, and no goals or entries. Use the seed's standard test password. Let D be the browser's local date at the start. Use Week and its day drawer to add or remove past entries. Reset the Progress date to D when returning to Goals if needed.

| ID | Steps | Expected |
| --- | --- | --- |
| UI1 | Open Goals and set Run to Weekly, target 1. | Run shows `Streak: 0 weeks`. Read has no streak label. Old is hidden. |
| UI2 | Add one Run entry in each of the two weeks before D's week. Return to Goals at D. | Run shows `Streak: 2 weeks` without a manual reload. |
| UI3 | Add one Run entry dated D and return to Goals at D. | Run shows `Streak: 3 weeks` and the existing `Goal reached` label. |
| UI4 | Select the date seven calendar days before D in Progress date. | Run shows `Streak: 2 weeks` for the newly selected period. |
| UI5 | Remove the Run entry in the week immediately before D's week. Return to Goals at D. | Run shows `Streak: 1 week`. The two-weeks-ago entry is separated by the missed week. |
| UI6 | Change the weekly target for Run to 2. | Run shows `Streak: 0 weeks`. |
| UI7 | Set Read to Monthly, target 1. Add one Read entry dated D and return to Goals. | Read shows `Streak: 1 month`. Run keeps its own streak. |
| UI8 | Remove Run's goal and confirm. | Run shows `No goal` and its streak disappears. Read's streak still appears. |

The Verifier runs the scenarios in order with Playwright MCP. Save one screenshot per scenario as `screenshots/UI1.png` through `screenshots/UI8.png` and record PASS/FAIL with expected and observed behaviour in the existing `verification.json` and `report.md` formats.

## 6. Rules for agents

- Agents do not create or switch branches. The human starts the run from the SPEC-002 branch of the same variant (see `docs/INSTRUCTIONS.md`).
- Keep the streak calculation on the server and reuse the progress endpoint and query.
- Add `data-testid="goal-streak-{habitId}"` to the label.
- The Tester creates the new acceptance file and its run outputs. The Implementer leaves the acceptance and test-support files unchanged.
- Preserve the existing specification files, schemas, migrations, auth, Docker files, and `.env`. Follow the existing server and client structure. Avoid new runtime dependencies.

## 7. Done when

- All existing and new server tests pass and the application builds.
- UI1–UI8 pass with screenshots and observations.
- The acceptance tests remain unchanged during implementation.
- A PR with evidence and run metrics is ready for human review.

## 8. Out of scope

Longest streak, streak history charts, historical target tracking, streaks based on consecutive days, notifications, and unrelated changes to Goals, Week, or Month.
