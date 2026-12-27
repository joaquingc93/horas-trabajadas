# Functional bug fixes (audit 2026-12-25)

- **Objective**: fix six functional bugs found in the audit, each covered by a test.
- **Why**: the app stores wrong hours and income, hides sessions, and can lose data.
- **Constraints**: keep the user's uncommitted work intact; Spanish UI copy; no new dependencies.
- **Out of scope**: deleting the last work center (deliberate, requested 2026-03-17; PRD 8.3 is outdated); export filename date; overlap warnings.
- **Commits**: T1-T6 in `6103efa`; T7-T8 in `6f67ca6`; T9-T10 in `1e452bd`; T11-T13 in the commit that adds this line.
- **TDD**: not configured. Regression test per task, seen failing first where feasible. Runner: `npx ng test --watch=false`.
- **Route**: one delegated writer (2+ non-trivial files); browser verification by the parent.

## Tasks
- [x] T1 Date pickers show and keep local wall time (entry and history edit); no hidden seconds.
- [x] T2 Range filter matches by session start date, inclusive; overnight shifts included.
- [x] T3 Date-only values never shift in negative UTC offsets (filters, chips, export summary).
- [x] T4 A failed storage read never leads to overwriting stored sessions or preferences.
- [x] T5 Edit validation errors are visible inside the edit modal.
- [x] T6 Legacy sessions without a work center are kept and visible under "Centro principal".
- [x] T7 Closing the share sheet reports "Exportación cancelada." instead of an export error (found on device; inline route).
- [x] T8 Excel stores rate, hours, income and totals as numbers with visible units (inline route).
- [x] T9 Session changes are saved before the list is updated, one at a time; a failed deletion is shown inside its modal (inline route).
- [x] T10 The history shows the year and marks sessions that end on a later day (inline route).
- [x] T11 Settings and work centers are saved before the screen and theme change, one at a time; a half-done center deletion says what was deleted (inline route: context already loaded, repeated mechanical edit).
- [x] T12 Failed saves show one clear Spanish message; the technical error goes to the console only (inline route).
- [x] T13 PDF and Excel mark sessions that end on a later day (inline route).

## Checks
- [x] Unit tests  - [x] Production build  - [x] Browser verification

## Evidence
- `npx ng test --watch=false`: 62 passed (13 files). `npm run build`: exit 0.
- Headless Chrome, Europe/Madrid and America/Bogota: picker matches the button; day-only change stores 26.00 h; range 23-23 shows the overnight shift; re-applying a filter does not shift it; edit error visible in the modal; sessions without a center appear under "Centro principal"; new users start with zero centers; a simulated read failure keeps the stored sessions and "Reintentar" recovers.
- Added during verification: the entry page wrongly asked for a work center after a failed read; it now offers "Reintentar".
- Specific-date chip text was checked by unit test only.
- 2026-12-26, T7-T8: cancel tests seen failing first; full suite 71 passed (14 files); `npm run build` exit 0.
- 2026-12-26, Galaxy A54 (debug APK, Europe/Madrid): update kept stored data; entry, filters, edit, delete and both exports passed. Dates were set through script, not touch; no file was actually sent to another app.
- The "squashed modal title" seen in a DevTools capture does not appear in real screen captures; no change made.
- 2026-12-26, T9-T10: 11 tests seen failing first; full suite 84 passed (14 files); `npm run build` exit 0. Headless Chrome (360 px, simulated full disk): the failed deletion keeps the session and shows the error, and retrying removes it. Not checked on the phone.
- 2026-12-26, Galaxy A54: `1e452bd` installed over the previous version; stored data unchanged, history shows the year.
- 2026-12-27, T11-T13: 15 tests seen failing first; full suite 96 passed (15 files); `npm run build` exit 0. Headless Chrome (360 px, simulated full disk): activating, adding and deleting a center and changing the theme leave the app unchanged; the same actions work once there is space. Exported PDF and Excel files inspected. Not checked on the phone.
- Known, not changed: a failed theme change shows no message; the Settings message sits below the list of centers and can be off screen.

## Next step
User decides on push and pull request.
