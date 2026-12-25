# Scenario coverage

Every acceptance scenario in `spec.md` and the test files that cover it (Principle III, task T161). A file is listed
for a scenario when its header comment or a test title names that scenario for that story. Browser tests (`*.spec.ts`)
run against the real app and API, and the rest are unit, component, or API integration tests. All of them pass in CI.

How this was made (2026-12-24): a script lists the scenario numbers that each test file names, and the table
below is its output. I then read the tests for the scenarios that only one or two files name, for example the
tooltip, the history rows, and the sign-out behavior, and checked that each one asserts what the scenario says.
That found one gap: scenario 2 of Settings, accounts, and appearance (a short transition when a tab opens) had no
transition at all. The app now fades between screens (150 ms, off for reduced motion) and
`settings-account.spec.ts` checks it. Treat a test file's header as a claim, and read the test when it matters.

The native Android and iOS builds are outside these scenarios and are tracked in T156.

## User Story 1: Log poops and see how many I have had

| Scenario | Tests |
|----------|-------|
| 1 | `entry-repo.test.ts`, `tracker-log-flow.spec.ts` |
| 2 | `dashboard-tracker.test.ts`, `entry-repo.test.ts`, `period.test.ts`, `tracker.spec.ts` |
| 3 | `dashboard-tracker.test.ts`, `period.test.ts`, `tracker.spec.ts` |
| 4 | `entry-repo.test.ts`, `tracker.spec.ts` |
| 5 | `dashboard-tracker.test.ts`, `tracker.spec.ts` |
| 6 | `dashboard-tracker.test.ts`, `entry-repo.test.ts`, `tracker.spec.ts` |
| 7 | `dashboard-tracker.test.ts` |

## User Story 2: Say where I pooped when I log

| Scenario | Tests |
|----------|-------|
| 1 | `log-entry-drawer.test.ts`, `log-entry.spec.ts` |
| 2 | `log-entry.spec.ts`, `place-list.test.ts` |
| 3 | `log-entry-drawer.test.ts`, `log-entry.spec.ts`, `place-list.test.ts` |
| 4 | `log-entry-drawer.test.ts`, `log-entry.spec.ts` |
| 5 | `log-entry-drawer.test.ts`, `log-entry.spec.ts` |
| 6 | `log-entry.spec.ts` |
| 7 | `log-entry.spec.ts` |
| 8 | `log-entry.spec.ts`, `unpinned-dialog.test.ts` |
| 9 | `add-hiding.test.ts`, `log-entry.spec.ts`, `suggest.spec.ts`, `unpinned-dialog.test.ts` |
| 10 | `log-entry.spec.ts`, `unpinned-dialog.test.ts` |
| 11 | `log-entry.spec.ts`, `unpinned-dialog.test.ts` |
| 12 | `log-entry.spec.ts`, `place-list.test.ts` |
| 13 | `log-entry-drawer.test.ts`, `log-entry.spec.ts` |
| 14 | `log-entry.spec.ts`, `unpinned-dialog.test.ts` |
| 15 | `log-entry.spec.ts`, `sync-engine.test.ts` |
| 16 | `add-button.test.ts`, `log-entry.spec.ts`, `suggest.spec.ts`, `unpinned-dialog.test.ts` |

## User Story 3: See my pattern on a calendar and a chart

| Scenario | Tests |
|----------|-------|
| 1 | `aggregates-calendar.test.ts`, `calendar-card.test.ts`, `calendar-chart.spec.ts` |
| 2 | `aggregates-calendar.test.ts`, `calendar-card.test.ts`, `calendar-chart.spec.ts` |
| 3 | `aggregates-calendar.test.ts`, `calendar-card.test.ts`, `calendar-chart.spec.ts` |
| 4 | `calendar-card.test.ts`, `calendar-chart.spec.ts` |
| 5 | `aggregates-chart.test.ts`, `calendar-chart.spec.ts`, `chart-card.test.ts` |
| 6 | `aggregates-chart.test.ts`, `calendar-chart.spec.ts`, `chart-card.test.ts` |
| 7 | `aggregates-chart.test.ts`, `calendar-chart.spec.ts`, `chart-card.test.ts` |

## User Story 4: Find toilets on the map

| Scenario | Tests |
|----------|-------|
| 1 | `locations-bbox.test.ts`, `map-browse.spec.ts`, `map-data.test.ts`, `map-view.test.ts` |
| 2 | `map-browse.spec.ts`, `map-data.test.ts`, `map-view.test.ts` |
| 3 | `location-details.test.ts`, `map-browse.spec.ts`, `map-view.test.ts` |
| 4 | `entered-here.test.ts`, `location-details.test.ts`, `map-browse.spec.ts`, `map-view.test.ts` |
| 5 | `entered-here.test.ts`, `location-details.test.ts`, `map-browse.spec.ts`, `map-view.test.ts` |
| 6 | `entered-here.test.ts`, `location-details.test.ts`, `map-browse.spec.ts`, `map-view.test.ts` |
| 7 | `entered-here.test.ts`, `location-details.test.ts`, `map-browse.spec.ts`, `map-view.test.ts` |
| 8 | `entered-here.test.ts`, `location-details.test.ts`, `map-browse.spec.ts`, `map-view.test.ts` |
| 9 | `geocode.test.ts`, `map-browse.spec.ts`, `map-data.test.ts`, `map-view.test.ts` |
| 10 | `locations-bbox.test.ts`, `map-browse.spec.ts`, `map-data.test.ts`, `map-view.test.ts` |
| 11 | `location-details.test.ts`, `locations-bbox.test.ts`, `map-browse.spec.ts`, `map-view.test.ts` |

## User Story 5: Suggest a toilet location

| Scenario | Tests |
|----------|-------|
| 1 | `add-button.test.ts`, `add-flow.test.ts`, `add-hiding.test.ts`, `suggest.spec.ts` |
| 2 | `add-button.test.ts`, `add-flow.test.ts`, `add-hiding.test.ts`, `suggest.spec.ts` |
| 3 | `add-button.test.ts`, `add-flow.test.ts`, `add-hiding.test.ts`, `suggest.spec.ts` |
| 4 | `add-flow.test.ts`, `add-form.test.ts`, `add-success.test.ts`, `suggest.spec.ts` |
| 5 | `add-form.test.ts`, `suggest.spec.ts`, `suggest.test.ts` |
| 6 | `add-flow.test.ts`, `add-success.test.ts`, `suggest.spec.ts`, `suggest.test.ts` |
| 7 | `add-success.test.ts`, `suggest.spec.ts`, `suggest.test.ts` |
| 8 | `add-form.test.ts`, `photos.test.ts`, `suggest.spec.ts`, `uploads.test.ts` |
| 9 | `add-button.test.ts`, `add-flow.test.ts`, `add-hiding.test.ts`, `suggest.spec.ts` |
| 10 | `add-flow.test.ts`, `add-form.test.ts`, `add-success.test.ts`, `suggest.spec.ts` |
| 11 | `suggest.spec.ts`, `suggest.test.ts` |
| 12 | `add-button.test.ts`, `suggest.spec.ts`, `suggest.test.ts` |
| 13 | `add-button.test.ts`, `suggest.spec.ts` |
| 14 | `add-button.test.ts`, `suggest-events.test.ts`, `suggest.spec.ts`, `suggest.test.ts` |
| 15 | `add-button.test.ts`, `suggest.spec.ts`, `suggest.test.ts` |

## User Story 6: Browse locations and follow my suggestions

| Scenario | Tests |
|----------|-------|
| 1 | `list-button.test.ts`, `locations-list.spec.ts`, `locations-list.test.ts`, `use-list.test.ts` |
| 2 | `locations-list.spec.ts`, `locations-list.test.ts` |
| 3 | `locations-list.spec.ts`, `locations-list.test.ts` |
| 4 | `locations-list.spec.ts`, `locations-list.test.ts` |
| 5 | `list-details.test.ts`, `locations-list.spec.ts`, `use-list.test.ts` |
| 6 | `list-details.test.ts`, `locations-list.spec.ts`, `use-list.test.ts` |
| 7 | `list-button.test.ts`, `locations-list.spec.ts`, `use-list.test.ts` |
| 8 | `locations-list.spec.ts`, `locations-list.test.ts`, `use-list.test.ts` |
| 9 | `list-button.test.ts`, `locations-list.spec.ts`, `locations-list.test.ts` |

## User Story 7: Admin approves or disapproves suggestions

| Scenario | Tests |
|----------|-------|
| 1 | `admin-review.spec.ts`, `admin-rows.test.ts` |
| 2 | `admin-review.spec.ts`, `admin-rows.test.ts` |
| 3 | `admin-review.spec.ts`, `admin-rows.test.ts` |
| 4 | `admin-review.spec.ts`, `review-dialog.test.ts`, `review-flow.test.ts` |
| 5 | `admin-review.spec.ts`, `review-dialog.test.ts`, `review-flow.test.ts` |
| 6 | `admin-review.spec.ts`, `review-dialog.test.ts`, `review-flow.test.ts` |
| 7 | `admin-review.spec.ts`, `review-dialog.test.ts`, `review-flow.test.ts` |
| 8 | `admin-review.spec.ts`, `review-dialog.test.ts`, `review-flow.test.ts` |
| 9 | `admin-review.spec.ts`, `decision.test.ts` |
| 10 | `admin-review.spec.ts`, `decision.test.ts` |
| 11 | `admin-review.spec.ts`, `decision.test.ts`, `review-flow.test.ts` |

## User Story 8: Admin sees how the app is used

| Scenario | Tests |
|----------|-------|
| 1 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts` |
| 2 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts`, `analytics.test.ts` |
| 3 | `activity.test.ts`, `admin-dashboard.spec.ts`, `analytics.test.ts` |
| 4 | `admin-dashboard.spec.ts`, `analytics.test.ts` |
| 5 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts`, `analytics.test.ts` |
| 6 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts`, `analytics.test.ts` |
| 7 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts`, `analytics.test.ts` |
| 8 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts`, `analytics.test.ts` |
| 9 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts`, `analytics.test.ts` |
| 10 | `admin-dashboard.spec.ts`, `analytics.test.ts` |
| 11 | `admin-dashboard.spec.ts`, `admin-dashboard.test.ts` |

## User Story 9: Settings, account, and appearance

| Scenario | Tests |
|----------|-------|
| 1 | `settings-account.spec.ts`, `tab-bar.test.ts` |
| 2 | `settings-account.spec.ts`, `tab-bar.test.ts` |
| 3 | `settings-account.spec.ts`, `settings-view.test.ts` |
| 4 | `settings-account.spec.ts`, `settings-view.test.ts` |
| 5 | `settings-account.spec.ts`, `settings-view.test.ts` |
| 6 | `session-lifecycle.test.ts`, `settings-account.spec.ts` |
| 7 | `session-lifecycle.test.ts`, `settings-account.spec.ts`, `settings-view.test.ts` |
| 8 | `account-settings.test.ts`, `settings-account.spec.ts` |
| 9 | `auth-forms.test.ts`, `settings-account.spec.ts` |
| 10 | `auth-forms.test.ts`, `settings-account.spec.ts` |
| 11 | `account-deletion.test.ts`, `account-settings.test.ts`, `settings-account.spec.ts` |
| 12 | `account-deletion.test.ts`, `account-settings.test.ts`, `settings-account.spec.ts` |
| 13 | `account-deletion.test.ts`, `account-settings.test.ts`, `settings-account.spec.ts` |
| 14 | `account-deletion.test.ts`, `settings-account.spec.ts` |
| 15 | `forgot-password.test.ts`, `settings-account.spec.ts` |
| 16 | `forgot-password.test.ts`, `settings-account.spec.ts` |
| 17 | `forgot-password.test.ts`, `settings-account.spec.ts` |

