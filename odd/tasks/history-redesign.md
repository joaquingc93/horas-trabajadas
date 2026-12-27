# History tab redesign (approved 2026-12-27)

- **Objective**: make the sessions the main content of the History tab.
- **Why**: on a Galaxy A54 the controls are fixed and use 480 of 832 px; not one full session is visible on open.
- **Source**: mockup approved by the user (https://claude.ai/artifact/VVY3kFxrpNDeQGNLeXa4Lj).
- **Constraints**: Spanish UI copy (informal "tú"); WCAG AA; touch targets of 44 px or more; light and dark themes; no new dependencies; stored data and exported files keep their format.
- **Out of scope**: the Registro tab, the work center selector's own sheet, currency.
- **TDD**: not configured. New logic gets unit tests. Runner: `npx ng test --watch=false`.
- **Route**: one delegated writer (2+ non-trivial files); browser and phone verification by the parent.
- **Delivery**: one branch from `master`, `feat/history-redesign`; the user decides on push and pull request.

## Tasks
- [x] H1 Pure helpers with tests: period ranges (this month, last month), month groups with subtotals, `8 h 30 min` durations, calendar month grid.
- [x] H2 Compact page: title with a labelled "Exportar" button, one-line work center, period chips, one totals card that stays visible, sort button, sessions grouped by month.
- [x] H3 One date sheet (range or separate days) replaces three date dialogs; one export sheet offers PDF and Excel.
- [x] H4 Tapping a session opens the editor; deletion lives inside it, with a confirmation step and visible errors.
- [x] H5 The theme switch shows only in Ajustes, so it no longer covers page headers.

## Checks
- [x] Unit tests: 126/126 (17 files)
- [x] Production build: exit 0, budget warnings only
- [x] Browser (headless Chrome, 384x832, light and dark): filters, date sheet, edit, failed delete and retry, PDF and Excel, center switch, no JS errors
- [x] Phone (Galaxy A54, dark): status bar clear, rate field and save button visible above the keyboard, PDF and Excel share sheets open and cancel, stored data unchanged
- [ ] Phone, Back button: leaves the app instead of closing the open sheet. The project has no `@capacitor/app`, so Ionic never receives the event. Not caused by this redesign; it needs a new dependency, so the user decides.

## Next step
User decides on the Back button fix, then on push and pull request.
