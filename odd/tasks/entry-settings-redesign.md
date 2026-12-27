# Registro and Ajustes redesign (approved 2026-12-27)

- **Objective**: record a session in as few taps as possible, and make Ajustes clear and safe.
- **Why**: Registro proposes now to now + 2 h, so both fields need correcting; the same date is picked twice. Ajustes puts delete next to edit, has an unlabelled theme switch and no usual rate.
- **Source**: mockup approved by the user (Registro and Ajustes).
- **Key case**: shifts that start in the evening and end after midnight. Entry and exit each show their own day.
- **Constraints**: Spanish UI copy (informal "tú"); WCAG AA; touch targets of 44 px or more; light and dark; no new dependencies; stored data and exports keep their format.
- **Out of scope**: Historial behaviour, currency, sessions longer than 24 h from Registro (Historial can still edit them).
- **TDD**: not configured. New logic gets unit tests. Runner: `npx ng test --watch=false`.
- **Route**: one delegated writer (2+ non-trivial files); browser and phone verification by the parent.
- **Delivery**: one branch from `master`, `feat/entry-settings-redesign`; the user decides on push and pull request.

## Tasks
- [x] R1 Pure helpers with tests: proposed day and times, exit day after midnight, next-day rule.
- [x] R2 Registro: one entry day, entry and exit time wheels, day under each time, result card, saved summary.
- [x] R3 The usual rate changes only in Ajustes; a rate typed in Registro applies to that session only.
- [x] R4 Ajustes: center list with a marked active one, edit sheet with rename and confirmed deletion, name, usual rate, labelled theme switch.
- [x] R5 Remove the floating theme switch and unused styles.

## Checks
- [x] Unit tests
- [x] Production build
- [x] Browser, light and dark
- [x] Phone

## Evidence
- Commits: `b862246` (R1-R3), `427e773` (R4, R5).
- 167 of 167 unit tests and the production build pass on the final code.
- Headless Chrome, 384 and 320 wide, both themes: no horizontal overflow or exceptions. 20:00 to 00:30 entered with the wheel was stored with the right local times, 4.5 h and 114.75 at 25.5 per hour; the usual rate stayed at 20.
- Change after review: while no day has been picked, typing overnight times moves the entry day to yesterday, unless a session already starts that day.
- Phone (Galaxy A54, dark theme): the wheel turns with a finger; Back closes the time, date, center and rate sheets one at a time and discards the draft; the keyboard leaves the rate field, the center name and its save button visible. Stored data identical before and after.
- Not tested: saving a session on the phone (checked in the browser only) and a screen reader.

## Next step
Push and pull request, when the user decides.
