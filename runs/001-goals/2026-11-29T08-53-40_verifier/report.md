# Verification report — SPEC-001: Habit Goals

- Spec: `specs/001-goals/spec.md`
- Branch: `baseline/spec-001-goals`
- App: http://localhost:5173, user `test` / `test1234`, fresh seed (habits `Run`, `Read` active; `Old` archived; no goals)
- Date: 2026-11-29
- Screenshots: `screenshots/UI1.png` … `screenshots/UI9.png`

## Results

| ID  | Status | Observation |
| --- | ------ | ----------- |
| UI1 | PASS   | `Goals` link in SideNav → URL `/goals`. Rows `🏃 Run` and `📚 Read`, both `No goal` with a `Set goal` button. Archived `Old` not listed; order matches the Habits page. |
| UI2 | PASS   | Modal `Set goal` opened with defaults Weekly / 1. Target 3 → `Save`: modal closed, row updated in place to `3 times per week` with `Edit` and `Remove`. |
| UI3 | PASS   | After full page reload, `Run` still shows `3 times per week` — goal persisted server-side. |
| UI4 | PASS   | `Edit` opened modal `Edit goal` pre-filled with Period `Weekly` selected and Target `3`. |
| UI5 | PASS   | Changed to Monthly / 12 → `Save`: row shows `12 times per month`. |
| UI6 | PASS   | `Read`, Weekly / 8 → `Save`: modal stayed open and showed exactly `Weekly goal must be between 1 and 7`; no native browser validation bubble; row unchanged. |
| UI7 | PASS   | `Cancel` closed the modal; `Read` still shows `No goal`. |
| UI8 | PASS   | `Remove` raised confirm `Remove goal for "Run"?`; after OK the row shows `No goal` with `Set goal`. |
| UI9 | PASS   | Today, Week, Month and Habits all render as before. Console for the whole session: 6 messages, 0 errors, 0 warnings. |

## Summary for the reviewer

All nine UI scenarios pass. The feature behaves as the spec describes:

- **Navigation and listing** — `/goals` is reachable from the side navigation after `Habits`; only active habits appear, in the Habits-page order, each with color dot, emoji and name.
- **Goal text** — exact wording `No goal`, `3 times per week`, `12 times per month` as specified.
- **Buttons per state** — `Set goal` without a goal; `Edit` + `Remove` with one.
- **Modal** — correct defaults (Weekly, 1), correct pre-fill when editing, `Save` / `Cancel` present; rows update immediately after `Save` without a page reload.
- **Validation** — the out-of-range weekly target (8) produced the spec's exact message in the modal, which stayed open and saved nothing; `noValidate` is clearly in effect since no browser bubble appeared.
- **Remove** — the `window.confirm` text matches the spec verbatim, including the quoted habit name.
- **No regressions** — the four pre-existing pages work and the session produced no console errors or warnings.

The spec's `data-testid` attributes are in place: Playwright resolved clicks via `goal-edit-{habitId}`, `goal-remove-{habitId}`, `goal-period`, `goal-target`, `goal-save` and `goal-cancel`.

Nothing failed, so there is no defect to diagnose. Two notes that are outside the UI scenarios and not failures: persistence after reload (UI3) confirms writes reach the server, but archive/unarchive goal retention and habit-deletion cascade (spec §2, last bullet) are only covered by the API acceptance tests, not by these scenarios; and this run exercised only the weekly out-of-range message, so the `Enter a whole number` and `Monthly goal must be between 1 and 31` messages were not seen in the browser.

RESULT: ALL_PASS
