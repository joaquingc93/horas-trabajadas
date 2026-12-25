# Functional bug fixes (audit 2026-12-25)

- **Objective**: fix six functional bugs found in the audit, each covered by a test.
- **Why**: the app stores wrong hours and income, hides sessions, and can lose data.
- **Constraints**: keep the user's uncommitted work intact; Spanish UI copy; no new dependencies.
- **Out of scope**: deleting the last work center (deliberate, requested 2026-03-17; PRD 8.3 is outdated); Excel cell types; export filename date; overlap warnings.
- **Commits**: none. The touched files hold large uncommitted user changes that cannot be separated safely, so committing is left to the user. Native review is per commit, so it is pending too.
- **TDD**: not configured. Regression test per task, seen failing first where feasible. Runner: `npx ng test --watch=false`.
- **Route**: one delegated writer (2+ non-trivial files); browser verification by the parent.

## Tasks
- [x] T1 Date pickers show and keep local wall time (entry and history edit); no hidden seconds.
- [x] T2 Range filter matches by session start date, inclusive; overnight shifts included.
- [x] T3 Date-only values never shift in negative UTC offsets (filters, chips, export summary).
- [x] T4 A failed storage read never leads to overwriting stored sessions or preferences.
- [x] T5 Edit validation errors are visible inside the edit modal.
- [x] T6 Legacy sessions without a work center are kept and visible under "Centro principal".

## Checks
- [x] Unit tests  - [x] Production build  - [x] Browser verification

## Evidence
- `npx ng test --watch=false`: 62 passed (13 files). `npm run build`: exit 0.
- Headless Chrome, Europe/Madrid and America/Bogota: picker matches the button; day-only change stores 26.00 h; range 23-23 shows the overnight shift; re-applying a filter does not shift it; edit error visible in the modal; sessions without a center appear under "Centro principal"; new users start with zero centers; a simulated read failure keeps the stored sessions and "Reintentar" recovers.
- Added during verification: the entry page wrongly asked for a work center after a failed read; it now offers "Reintentar".
- Specific-date chip text was checked by unit test only. Not tested on Android.

## Next step
User decides how to commit. Native review pending until then.
