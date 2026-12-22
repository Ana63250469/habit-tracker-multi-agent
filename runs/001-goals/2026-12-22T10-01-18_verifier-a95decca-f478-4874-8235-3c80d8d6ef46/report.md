# Verification report: SPEC-001 Habit Goals

All 9 UI scenarios pass. Screenshots are in `screenshots/`.

| ID  | Status | Observation |
| --- | ------ | ----------- |
| UI1 | PASS | `/goals` lists `Run` and `Read` with `No goal`; `Old` is not listed. |
| UI2 | PASS | Modal closed; `Run` shows `3 times per week` with `Edit` and `Remove`. |
| UI3 | PASS | `3 times per week` is still shown after a full page load. |
| UI4 | PASS | Form pre-filled with `Weekly` and `3`. |
| UI5 | PASS | `Run` shows `12 times per month`. |
| UI6 | PASS | Error `Weekly goal must be between 1 and 7`; modal stayed open; no save request sent. |
| UI7 | PASS | After `Cancel`, `Read` still shows `No goal`. |
| UI8 | PASS | Dialog read `Remove goal for "Run"?`; after OK, `Run` shows `No goal`. |
| UI9 | PASS | Today, Week, Month and Habits opened and showed the seed habits; no console errors or warnings. |

## Summary for the reviewer

**What works:** setting, editing and removing a goal, and the weekly range error. Rows updated without a page
reload in UI2, UI5 and UI8.

**What fails:** nothing in UI1–UI9.

**Also checked**
- All `data-testid`s from section 7 are present.
- `Goals` comes after `Habits` in both `SideNav` and `BottomNav` (the latter at 390 px width). The `SideNav` icon is `Target`.
- A new goal form defaults to `Weekly` and `1`.

**Limits of this check**
- UI9: the four pages were opened, but logging, editing, archiving and reordering were not exercised. There was no
  earlier version to compare with.
- UI3: the reload was done by loading `/goals` again, not with the browser's reload button.
- Not covered by UI1–UI9 and not tested here: the monthly range and `Enter a whole number` messages, the singular
  text (`1 time per week`), the empty state (`No habits yet.`), and a goal reappearing after unarchiving.

**Screenshots:** `UI9.png` shows Habits; the other pages are `UI9-today.png`, `UI9-week.png` and `UI9-month.png`.
My first UI9 attempts used wrong link selectors and captured the Goals page; those files were overwritten with the
correct pages.

RESULT: ALL_PASS
