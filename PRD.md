# Product Requirements Document

## Product Name

Horas Trabajadas

## Document Status

Draft based on the current implemented product scope in this repository.

## 1. Product Overview

Horas Trabajadas is a mobile-first work-hours tracking app built with Ionic and Angular. It helps independent workers and hourly employees register worked shifts, organize them by work center, review historical records, and export filtered summaries as PDF or Excel.

The current product is optimized for local-first usage: all sessions and preferences are persisted on the device through Ionic Storage, with no login or backend dependency.

## 2. Problem Statement

Many hourly workers need a lightweight way to:

- record start and end times quickly,
- estimate earnings immediately,
- separate records by job site or client,
- review totals for a date range,
- export reports without relying on a spreadsheet or payroll system.

Generic note apps and spreadsheets are slow on mobile, easy to misconfigure, and do not guide users through the daily workflow of shift tracking.

## 3. Product Vision

Provide a simple, reliable, mobile-friendly shift tracker that makes it easy to capture work sessions, understand earnings, and export clean summaries from a single app.

## 4. Target Users

### Primary Users

- Freelancers paid by the hour
- Contractors working across multiple locations or clients
- Employees who want an independent personal log of hours worked

### User Characteristics

- Need fast mobile entry
- Prefer simple workflows over complex payroll software
- Often switch between multiple work centers
- Need basic reporting for personal tracking, employer review, or invoicing support

## 5. Goals

- Let users register a work session in under 30 seconds
- Keep worked hours and earnings calculations accurate and easy to verify
- Separate history by active work center
- Make date-range review simple on mobile
- Allow export to PDF and Excel from the same history screen
- Preserve data locally between app sessions

## 6. Non-Goals

- Payroll processing
- Multi-user collaboration
- Cloud sync
- Authentication and user accounts
- Tax calculation
- Employer scheduling or calendar planning
- Backend APIs or admin dashboards

## 7. Core User Stories

- As a worker, I want to log the start and end of a shift so I can keep an accurate record of hours worked.
- As a worker, I want to set or reuse an hourly rate so I can see expected earnings before saving.
- As a worker, I want to assign sessions to a specific work center so I can separate jobs or locations.
- As a worker, I want to view my historical sessions filtered by date so I can review hours and income for a period.
- As a worker, I want to edit or delete a saved session so I can correct mistakes.
- As a worker, I want to export a filtered report so I can share it externally.
- As a worker, I want my settings and history to stay available on my device without re-entering them.

## 8. Functional Requirements

### 8.1 Navigation

- The app must provide bottom-tab navigation for `Registro`, `Historial`, and `Ajustes`.
- The root route must redirect to the entry screen.
- The app must allow theme toggling from the global shell.

### 8.2 Session Registration

- Users must be able to create a work session from the `Registro` screen.
- A session must include:
  - start date and time,
  - end date and time,
  - hourly rate,
  - active work center.
- If no active work center exists, the app must block session creation and direct the user to settings.
- The app must validate that end time is strictly later than start time.
- The app must reject invalid or negative hourly rates.
- The app must show a live preview of calculated hours and estimated earnings before save.
- After saving successfully, the app must:
  - persist the session locally,
  - show success feedback,
  - display the last saved session summary,
  - update the default hourly rate preference.

### 8.3 Work Center Management

- Users must be able to create work centers from `Ajustes`.
- Work center names must be required, trimmed, limited in length, and unique case-insensitively.
- Users must be able to activate a work center.
- Users must be able to rename a work center.
- Users must be able to delete any work center, including the last one. Deleting the last one leaves no active work center, so session creation stays blocked until a new one is created (see 8.2).
- Deleting a work center must also remove its associated sessions after confirmation.

### 8.4 User Preferences

- Users must be able to save a display name.
- The app must persist:
  - user name,
  - default hourly rate,
  - dark mode preference,
  - work centers,
  - active work center.
- The app must restore preferences on app launch.

### 8.5 Session History

- The `Historial` screen must show only sessions for the active work center.
- Users must be able to filter sessions by `Desde` and `Hasta` dates.
- The history view must show:
  - active work center,
  - filtered total hours,
  - filtered total earnings,
  - list of sessions in the selected range.
- The app must show an empty state when no sessions match the selected range.

### 8.6 Session Editing And Deletion

- Users must be able to edit an existing session from the history list.
- Edit flow must support updating start date, end date, and hourly rate.
- Edited sessions must be revalidated with the same business rules as creation.
- Users must be able to delete a session from the history list.
- Session deletion must require explicit confirmation.

### 8.7 Exporting

- Users must be able to export the filtered session list as PDF.
- Users must be able to export the filtered session list as Excel.
- Export filenames must include normalized user and active work center context.
- On web, exports must download locally.
- On native platforms, exports must be written to cache and shared through the platform share flow when available.

## 9. UX Requirements

- The app must be mobile-first and usable with touch interactions.
- Date and time selection must use consistent modal picker flows.
- Feedback must be immediate and clear for validation, success, and destructive actions.
- Key totals and active work center context must remain easy to scan.
- Forms and destructive actions must include accessible labels and live status messaging where appropriate.
- The experience must work in both light and dark themes.

## 10. Data Model Summary

### Work Session

- `id`
- `workCenterId`
- `startIso`
- `endIso`
- `durationHours`
- `hourlyRate`
- `totalIncome`
- `createdAtIso`

### Preferences

- `userName`
- `defaultHourlyRate`
- `darkMode`
- `workCenters`
- `activeWorkCenterId`

## 11. Success Metrics

### Product Metrics

- Percentage of sessions saved successfully without validation errors
- Average time to log a new session
- Export completion rate for PDF and Excel
- Percentage of users with more than one saved work center

### Quality Metrics

- Zero invalid persisted sessions where `end <= start`
- Zero session saves without an active work center
- No data corruption during local load/save cycles
- Stable mobile usability across webview and browser contexts

## 12. Constraints And Assumptions

- The current implementation is local-first and does not depend on a backend.
- Data persistence relies on Ionic Storage and device/browser-local storage.
- Export behavior differs slightly between web and native platforms.
- The app is built as a standalone Angular application with Ionic UI and Capacitor support.

## 13. Risks

- Local-only storage means users can lose data if storage is cleared or the app is removed.
- Work center deletion cascades to associated sessions and can cause irreversible data loss.
- Storage schema resets or migrations must be handled carefully to avoid wiping user data unexpectedly.
- Lack of sync means users cannot access the same history across devices.

## 14. Future Opportunities

- Cloud backup and sync
- Authentication and multi-device access
- CSV export and richer reporting
- Wage summaries by week or month
- Notes, tags, or categories per session
- Reminder notifications for starting or ending a shift
- Data import from spreadsheets

## 15. Release Acceptance Criteria

- A user can create at least one work center and activate it.
- A user can save a valid work session with start, end, and hourly rate.
- The app blocks invalid date ranges and missing work center state.
- The history screen reflects only sessions for the active work center.
- Users can edit and delete sessions successfully.
- Users can export filtered reports as PDF and Excel.
- Preferences and sessions persist after app restart.
- The app remains usable in both light and dark mode.

## 16. Relevant Implementation Areas

- `src/app/app.ts` and `src/app/app.html` - app shell, tabs, theme toggle
- `src/app/pages/entry/` - session registration flow
- `src/app/pages/history/` - filtering, totals, edit/delete, export
- `src/app/pages/usuario/` - settings and work center management
- `src/app/services/preferences.service.ts` - preferences and work centers
- `src/app/services/sessions-store.service.ts` - session business logic
- `src/app/services/session-storage.service.ts` - local persistence
