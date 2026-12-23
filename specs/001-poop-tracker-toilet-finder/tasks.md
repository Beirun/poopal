---

description: "Task list for the Poop Tracker and Toilet Finder feature"
---

# Tasks: Poop Tracker and Toilet Finder

**Input**: Design documents from `specs/001-poop-tracker-toilet-finder/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [contracts/realtime-events.md](./contracts/realtime-events.md), [quickstart.md](./quickstart.md)

**Tests**: Required, not optional. The constitution (Principle II) makes test-first mandatory, and Principle III requires every acceptance scenario in the spec to map to an automated test. Within each story, test tasks come first and MUST be written and seen failing before the implementation tasks that follow them.

**Organization**: Tasks are grouped by user story. Stories 1 and 2 are both P1 and together form the MVP.

## Format: `- [ ] T### [P?] [US#?] Description with file path`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[US#]**: the user story the task belongs to. Setup, Foundational, and Polish tasks have none.
- Paths follow the layout in plan.md: `apps/api`, `apps/mobile`, `packages/shared`.
- `data-model.md Entity.field` citations point to the canonical constraint. Tasks do not restate it unless they add to it.

## Working rules from the constitution

- **Branches and commits**: each task is one pull request. Task `T012` uses the branch `feature/task-012`, cut from `staging` (constitution, Development Workflow). Commit subjects follow the `commit-format` skill. One intent per commit.
- **Test-first**: for every implementation task, its test task MUST exist, fail for the expected reason, and then pass.
- **Dependencies**: any new dependency needs its justification in the pull request (research.md section 7 has the approved list).
- **Spikes**: any throwaway spike is deleted or rewritten test-first before merging.

## Scenario coverage

Every acceptance scenario in spec.md maps to at least one test task below. The scenario numbers are in each test task's description.

| Story | Scenarios | Covered by |
|-------|-----------|-----------|
| US1 | 1 to 7 | T041 to T044, and scenario 1 also by T057 and User Story 2's tests |
| US2 | 1 to 16 | T050 to T057 |
| US3 | 1 to 7 | T066 to T070 |
| US4 | 1 to 11 | T075 to T080 |
| US5 | 1 to 15 | T089 to T096 |
| US6 | 1 to 9 | T108 to T111 |
| US7 | 1 to 11 | T116 to T120 |
| US8 | 1 to 11 | T125 to T129 |
| US9 | 1 to 17 | T135 to T140, plus T036 (scenarios 1 and 2), T038 (scenarios 9 and 10 in the UI), and T021 (scenarios 10 and 15 to 17 at the API level) |

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Workspace, tooling, scaffolds, and the Docker environment.

- [ ] T001 Create the pnpm workspace root: `package.json` (scripts `env:up`, `env:down`, `env:reset`, `lint`, `typecheck`, `test`, `test:integration`, `test:e2e`, `dev:web`, `dev:tauri`, `dev:android`), `pnpm-workspace.yaml`, `tsconfig.base.json` (strict), `.nvmrc` (Node 24), `.gitignore`
- [ ] T002 [P] Configure linting and formatting: `eslint.config.js` (flat config, `eslint-plugin-vue`, `typescript-eslint`), `.prettierrc`, `.editorconfig`
- [ ] T003 [P] Scaffold `packages/shared` with `package.json`, `tsconfig.json`, `vitest.config.ts`, and an empty `src/index.ts`
- [ ] T004 [P] Scaffold `apps/api` with `package.json` (Hono, `@hono/zod-openapi`, `@hono/node-server`, Better Auth, Drizzle, `postgres`, Nodemailer, AWS SDK S3 client and presigner, Pino), `tsconfig.json`, `vitest.config.ts`, `drizzle.config.ts`
- [ ] T005 [P] Scaffold `apps/mobile` with Vite, Vue 3, TypeScript, Vue Router, Pinia, TanStack Query, Tailwind CSS 4: `package.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/App.vue`, `src/styles/main.css`
- [ ] T006 Initialize Tauri 2 in `apps/mobile/src-tauri` (`Cargo.toml`, `tauri.conf.json`, `src/lib.rs`) and register the `sql` (sqlite feature), `geolocation`, and `store` plugins with least-privilege capabilities in `capabilities/default.json`
- [ ] T007 [P] Initialize shadcn-vue (`apps/mobile/components.json`) and add the components Drawer, Dialog, Alert Dialog, Tooltip, Progress, Calendar, Range Calendar, Chart, Sonner, Switch, Checkbox, Input, Textarea, Label, Form, Badge, Scroll Area, Skeleton under `apps/mobile/src/components/ui/`
- [ ] T008 [P] Add the mapcn-vue map components with `npx shadcn-vue@latest add https://mapcn-vue.com/r/map.json` into `apps/mobile/src/components/ui/map/`
- [ ] T009 [P] Install `motion-v`, VeeValidate, Zod, date-fns, and `@sqlite.org/sqlite-wasm` in `apps/mobile/package.json`
- [ ] T010 Write `docker-compose.yml` with `postgres` (PostGIS image), `s3` (`cgr.dev/chainguard/minio:latest`, `user: "0:0"`, no container healthcheck), `mailpit`, and `api` (source mounted, restarts on change), plus `docker/postgres/init/01-extensions.sql` (`postgis`, `pg_trgm`) and `docker/api.Dockerfile`
- [ ] T011 Write `scripts/env.sh` and wire the root scripts `env:up`, `env:down`, `env:reset` (reset drops volumes, starts services, waits for `/minio/health/live`, creates the photo bucket, applies migrations, runs the seed) per FR-077 and FR-079
- [ ] T012 [P] Configure test runners: `apps/mobile/vitest.config.ts` (happy-dom), `apps/mobile/playwright.config.ts` (browser build, 360 px mobile viewport, fake geolocation), and `apps/api/vitest.config.ts` (single worker, shared database)
- [ ] T013 [P] Configure Rust checks: `apps/mobile/src-tauri/rustfmt.toml`, `clippy` set to deny warnings, and root scripts `lint:rust` and `test:rust`
- [ ] T014 Define the CI pipeline in `.github/workflows/ci.yml` running lint, typecheck, unit, integration (services from `docker-compose.yml`), and Playwright tests on every pull request. It assumes GitHub Actions, and research.md section 9 says the provider is not decided, so adjust if another one is chosen
- [ ] T015 [P] Write `README.md` with prerequisites, the commands to start, stop, and reset the environment, the test commands, the seed accounts, and the service ports (FR-080)
- [ ] T016 Spike on a real Android device: confirm the Tauri SQL plugin (sqlite), geolocation, and store plugins work, and record the result in `specs/001-poop-tracker-toilet-finder/research.md` section 2.1. Delete any spike code before merging (constitution Principle II)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared schemas, database, accounts, realtime, local database, app shell, and sign-in. No user story starts before this phase is done.

**CRITICAL**: Every story depends on this phase.

### Shared package

- [ ] T017 [P] Write failing tests for the shared schemas in `packages/shared/tests/schemas.test.ts`: `NewLocation` bounds (data-model.md `toilet_location.floor_number`, `toilet_location.nearby`, `toilet_location.other_details`, `toilet_location.geom`), `NewEntry` rule that `locationId` is required exactly when `placeKind` is `location` (data-model.md `poop_entry.place_kind`, `poop_entry.location_id`), and the limits constants
- [ ] T018 Implement `packages/shared/src/limits.ts` (suggestion limit 5, photo count 5, photo size 5 MB, nearby limit 10, ping interval 25 s, watchdog 60 s), `src/enums.ts`, and `src/schemas/` (`location.ts`, `entry.ts`, `analytics.ts`, `errors.ts`, `me.ts`) matching `contracts/openapi.yaml` and citing data-model.md for every constrained field, then export them from `src/index.ts` (depends on T017)

### API foundation

- [ ] T019 [P] Write failing integration tests for the database constraints in `apps/api/tests/integration/schema.test.ts`: `toilet_location.decided_at` is null exactly when `toilet_location.status` is `pending`, `toilet_location.floor_number` range, `photo.position` unique per location and limited to 0 through 4, `photo.size_bytes` and `photo.content_type`, `poop_entry.location_id` required exactly when `poop_entry.place_kind` is `location`, and `activity_record` primary key (data-model.md)
- [ ] T020 Implement the Drizzle schema in `apps/api/src/db/schema.ts`, generate the Better Auth tables with the `role` column (`user.role`), and create the migration in `apps/api/drizzle/`. Cover data-model.md fields `user.email`, `toilet_location.geom`, `toilet_location.address_text`, `toilet_location.has_bidet`, `toilet_location.floor_number`, `toilet_location.nearby`, `toilet_location.other_details`, `toilet_location.status`, `toilet_location.submitted_by`, `toilet_location.decided_by`, `toilet_location.decided_at`, `photo.location_id`, `photo.uploader_id`, `photo.storage_key`, `photo.content_type`, `photo.size_bytes`, `photo.position`, `poop_entry.id`, `poop_entry.user_id`, `poop_entry.logged_at`, `poop_entry.place_kind`, `poop_entry.location_id`, `poop_entry.deleted_at`, `poop_entry.change_seq`, `activity_record.user_id`, `activity_record.day`. Add the spatial, trigram, and sync indexes from data-model.md (depends on T019)
- [ ] T021 [P] Write failing tests in `apps/api/tests/integration/auth.test.ts` for Better Auth: sign-up always creates `user.role = user` even when the request sends `role` (FR-028), a bearer token is returned on sign-up and sign-in, 401 without a token, 403 for a regular user on an admin route (FR-029), a reset request gives the same answer for known and unknown emails, the reset link lives 3600 seconds and works once (FR-073), and admin accounts cannot be deleted while others can (FR-075)
- [ ] T022 Implement `apps/api/src/auth/auth.ts` (email and password, bearer plugin, `role` additional field with `input: false`, `resetPasswordTokenExpiresIn: 3600`, `deleteUser` with a `beforeDelete` that blocks admins), `apps/api/src/auth/mailer.ts` (Nodemailer SMTP), and `apps/api/src/auth/roles.ts` (`requireUser`, `requireAdmin` middleware) (depends on T020, T021)
- [ ] T023 [P] Implement `apps/api/src/lib/config.ts`, `logger.ts` (Pino), `clock.ts` (injectable), and `errors.ts` with the error codes from `contracts/openapi.yaml`
- [ ] T024 Implement `apps/api/src/app.ts` (`OpenAPIHono` with `defaultHook` returning 422 `validation_failed`, mount Better Auth at `/api/auth/*`, `app.doc('/openapi.json')` on the original instance, chain `.openapi(...)` routes before plain routes) and `apps/api/src/server.ts` (`@hono/node-server`), and a `GET /v1/me` route returning role and suggestion quota (depends on T022, T023)
- [ ] T025 [P] Write a contract test harness in `apps/api/tests/contract/openapi.test.ts` that loads `contracts/openapi.yaml` and validates real responses against it with Ajv, plus a check that the served `/openapi.json` covers every path in the contract
- [ ] T026 [P] Write failing integration tests in `apps/api/tests/integration/events.test.ts` for `GET /v1/events` per `contracts/realtime-events.md`: 401-free anonymous stream gets only public events, signed-in stream gets its own events, a `ping` event arrives at least every 30 seconds (interval configurable in tests), NOTIFY reaches the client within 2 seconds, and the LISTEN connection is released after the client leaves
- [ ] T027 Implement `apps/api/src/services/realtime.ts` (publish with `pg_notify` inside the transaction, listen, filter by recipient) and `apps/api/src/routes/events.ts` (`streamSSE`, `ready` and `ping` events, `onAbort` cleanup) (depends on T026, T024)
- [ ] T028 Write `apps/api/seed/seed.ts` creating `user@poopal.test`, `user2@poopal.test`, and `admin@poopal.test` through Better Auth (admin role set directly in the database), and wire it into `pnpm env:reset` (FR-078)
- [ ] T029 [P] Implement the reset page in `apps/api/src/routes/reset-page.tsx` (a minimal HTML form served by the API that posts to `/api/auth/reset-password`, since a mobile deep link would need another plugin) and record this decision in `specs/001-poop-tracker-toilet-finder/research.md` section 3.2 (depends on T022)

### App foundation

- [ ] T030 [P] Write failing tests for the local database in `apps/mobile/tests/unit/local-db.test.ts` on the WebAssembly executor: migrations create `local_entry`, `sync_meta`, `activity_outbox`, and `app_setting`, and enforce `local_entry.sync_state` values and the place and location rule (data-model.md `local_entry.place_kind`, `local_entry.location_id`)
- [ ] T031 Implement `apps/mobile/src/lib/local-db/` with `executor.ts` (the `SqlExecutor` interface with `execute` and `select`), `tauri-executor.ts` (`@tauri-apps/plugin-sql`), `wasm-executor.ts` (`@sqlite.org/sqlite-wasm`), `migrations/001_init.sql`, `migrations.ts`, and `index.ts` (picks the executor with `isTauri()`). Migrations run from JavaScript through the executor so tests run the same SQL, which differs from research.md section 2.1 that registers them in Rust, so update that section. Cover data-model.md fields `local_entry.id`, `local_entry.owner_id`, `local_entry.logged_at`, `local_entry.place_kind`, `local_entry.location_id`, `local_entry.location_label`, `local_entry.sync_state`, `local_entry.deleted_at`, `local_entry.server_seq`, `activity_outbox.day`, `activity_outbox.sent` (depends on T030, T016)
- [ ] T032 [P] Write failing tests in `apps/mobile/tests/unit/api-client.test.ts` for the API client and token storage: bearer header added when signed in, `set-auth-token` saved, 401 clears the session, offline detection
- [ ] T033 Implement `apps/mobile/src/lib/api-client.ts`, `auth-client.ts` (Better Auth Vue client with bearer), `token-storage.ts` (Tauri store with `localStorage` fallback in the browser), `network.ts`, `clock.ts` (injectable), and `geolocation.ts` (plugin on device, `navigator.geolocation` in the browser, `?pos=lat,lng` override) (depends on T032)
- [ ] T034 [P] Write failing tests in `apps/mobile/tests/unit/realtime.test.ts`: event parsing, `ping` ignored, 60 seconds of silence triggers a reconnect (fake clock), backoff from 1 to 30 seconds, and a refetch callback runs after each reconnect
- [ ] T035 Implement `apps/mobile/src/lib/realtime.ts` (`fetch` stream reader) and `apps/mobile/src/lib/query.ts` (TanStack Query client plus event-to-invalidation wiring) (depends on T034, T033)
- [ ] T036 [P] Write failing component tests in `apps/mobile/tests/component/tab-bar.test.ts` for the floating pill tab bar: three tabs Dashboard, Map, Settings at the bottom center, the active tab highlighted, tapping a tab opens its screen (covers US9 scenarios 1 and 2, FR-002)
- [ ] T037 Implement `apps/mobile/src/router.ts` (hash history, three tab routes), `apps/mobile/src/App.vue`, `apps/mobile/src/components/TabBar.vue` (`motion-v` with `layoutId` for the active pill), and placeholder views for Dashboard, Map, and Settings (depends on T036)
- [ ] T038 [P] Write failing component tests in `apps/mobile/tests/component/auth-forms.test.ts` for the sign-in and sign-up forms: validation with the shared schemas, error messages, signed-in state in the session store with the role (covers US9 scenarios 9 and 10 at the UI level, FR-072)
- [ ] T039 Implement `apps/mobile/src/features/auth/` (`SignInView.vue`, `SignUpView.vue`, `session.ts` Pinia store with role, route guards that only hide admin screens) (depends on T038, T033, T037)
- [ ] T040 [P] Define the monochrome theme tokens (light and dark) in `apps/mobile/src/styles/theme.css`, the reduced-motion helper in `apps/mobile/src/lib/motion.ts`, and safe-area and 44 px touch-target utilities (FR-001, FR-003, FR-004)

**Checkpoint**: Foundation ready. Stories can start.

---

## Phase 3: User Story 1 - Log poops and see how many I have had (Priority: P1) 🎯 MVP

**Goal**: The tracker Dashboard: a count card, period selection, history, delete, and storage that survives restarts, with no account needed.

**Independent Test**: Seed entries through the entry repository, switch the period through each option, and check the card and history agree. Reload offline and confirm the entries remain. Scenario 1 (the Log new entry flow) is exercised end to end by User Story 2's tests.

### Tests for User Story 1 (write first, confirm they fail)

- [ ] T041 [P] [US1] Unit tests for period utilities in `apps/mobile/tests/unit/period.test.ts`: Today, This week (locale first weekday), This month, This year, custom range with both end days included, and an end date before the start date is invalid (scenarios 2 and 3)
- [ ] T042 [P] [US1] Unit tests for the entry repository in `apps/mobile/tests/unit/entry-repo.test.ts` on the WebAssembly executor: insert with a place, owner filtering (null versus a user id), delete, count and list for a period newest first, place label per row (scenarios 4, 6, and 7; data-model.md `local_entry.owner_id`, `local_entry.place_kind`, `local_entry.location_label`)
- [ ] T043 [P] [US1] Component tests for the tracker Dashboard in `apps/mobile/tests/component/dashboard-tracker.test.ts`: card and history follow the period (scenario 2), custom range (scenario 3), empty state pointing to Log new entry (scenario 5), delete lowers the count (scenario 6), rows show Home, Unpinned Location, or the toilet name (scenario 7)
- [ ] T044 [P] [US1] End-to-end test in `apps/mobile/tests/e2e/tracker.spec.ts`: seed entries, check every period option, reload the page offline and confirm the entries remain (scenarios 2 to 5)

### Implementation for User Story 1

- [ ] T045 [US1] Implement `apps/mobile/src/features/dashboard/period.ts` (depends on T041)
- [ ] T046 [US1] Implement `apps/mobile/src/lib/local-db/entry-repo.ts` (insert, delete, list, count, owner filter) (depends on T042, T031)
- [ ] T047 [P] [US1] Implement `apps/mobile/src/features/dashboard/SummaryCard.vue` and `PeriodSelector.vue` (This year, This month, This week, Today, Specific range with the Range Calendar) (depends on T045)
- [ ] T048 [P] [US1] Implement `apps/mobile/src/features/dashboard/HistoryList.vue` with place labels, delete, and the empty state (depends on T046)
- [ ] T049 [US1] Implement `apps/mobile/src/features/dashboard/TrackerDashboard.vue` composing the card, period selector, and history, and `apps/mobile/src/features/dashboard/DashboardView.vue` that renders the tracker for non-admins (admin analytics arrive in User Story 8), with the Log new entry button placed and wired in User Story 2 (depends on T047, T048, T037)

**Checkpoint**: The tracker works with seeded data, offline, with no account.

---

## Phase 4: User Story 2 - Say where I pooped when I log (Priority: P1) 🎯 MVP

**Goal**: Log new entry opens the place drawer (Home, Unpinned Location, then the nearest approved toilets), saves one entry, and for signed-in users syncs it to the account even after being offline.

**Independent Test**: With seeded approved toilets around a fake position, open the drawer, check the order, save one entry of each kind, check history and the toilet's "entered here" number, and the Unpinned Location dialog. Repeat signed in with the network off, then on.

### Tests for User Story 2 (write first, confirm they fail)

- [ ] T050 [P] [US2] Integration and contract tests for `GET /v1/locations/nearby` in `apps/api/tests/integration/nearby.test.ts`: approved only, nearest first, at most 10, public, 422 on bad input, and the position is not stored (SC-017; data-model.md `toilet_location.geom`, `toilet_location.status`)
- [ ] T051 [P] [US2] Integration tests for `PUT /v1/entries/{id}`, `DELETE /v1/entries/{id}`, and `GET /v1/entries/changes` in `apps/api/tests/integration/entries.test.ts`: idempotent create (201 then 200), a deleted id is not revived, `locationId` required exactly for `placeKind` `location` and must be approved, `loggedAt` not more than 5 minutes ahead, tombstones in the changes feed, cursor paging, one user cannot see another's entries, 401 without a token (FR-025; data-model.md `poop_entry.id`, `poop_entry.logged_at`, `poop_entry.place_kind`, `poop_entry.location_id`, `poop_entry.deleted_at`, `poop_entry.change_seq`)
- [ ] T052 [P] [US2] Unit tests for the place list builder in `apps/mobile/tests/unit/place-list.test.ts`: Home first and Unpinned Location second always, up to 10 nearest approved toilets after them, a short note and only the two placeholders when location is unavailable, nothing is nearby, or the network is down (scenarios 2 and 12; SC-016, SC-017)
- [ ] T053 [P] [US2] Unit tests for the sync engine in `apps/mobile/tests/unit/sync-engine.test.ts`: an offline save stays pending and shows at once, the push is idempotent and retried, deleting an unsent entry removes it without ever sending it, pull with a cursor applies tombstones, and a pending count is available for the sign-out warning (scenario 15; SC-020; data-model.md `local_entry.sync_state`, `local_entry.server_seq`, `local_entry.deleted_at`)
- [ ] T054 [P] [US2] Component tests for the drawer in `apps/mobile/tests/component/log-entry-drawer.test.ts`: full-screen drawer with a close control and a full-width Save entry button (scenario 1), toilet row shows icon, truncated text, and distance (scenario 3), Save disabled until a place is chosen (scenario 4), one selection that moves on tap (scenario 5), close without saving creates nothing (scenario 13), Save entry creates exactly one entry on repeated taps (FR-020)
- [ ] T055 [P] [US2] Component tests for the Unpinned Location dialog in `apps/mobile/tests/component/unpinned-dialog.test.ts`: Add and No Thanks shown after saving Unpinned Location (scenario 8), Add requests the add flow (scenario 9), No Thanks closes and stays on the Dashboard (scenario 10), signed out gets the sign-in prompt (scenario 11), at the suggestion limit the flow does not start (scenario 16), the saved entry stays Unpinned Location (scenario 14; data-model.md `poop_entry.place_kind`)
- [ ] T056 [P] [US2] End-to-end test in `apps/mobile/tests/e2e/log-entry.spec.ts`: signed-out and signed-in journeys covering scenarios 1 to 16, including saving a pinned toilet and seeing the toilet's number include the user (scenario 7), and signed-in saving with `context.setOffline(true)` then back online (scenario 15)
- [ ] T057 [P] [US2] End-to-end test in `apps/mobile/tests/e2e/tracker-log-flow.spec.ts` for User Story 1 scenario 1: Log new entry, choose a place, Save entry, then the history and count update within 1 second (SC-001)

### Implementation for User Story 2

- [ ] T058 [US2] Implement `apps/api/src/services/locations.ts` (nearest approved locations with a PostGIS distance order) and `apps/api/src/routes/locations.ts` with `GET /v1/locations/nearby` (depends on T050, T024)
- [ ] T059 [US2] Implement `apps/api/src/services/entries.ts` and `apps/api/src/routes/entries.ts` with `PUT` and `DELETE /v1/entries/{id}` and `GET /v1/entries/changes`, assigning `poop_entry.change_seq` from a global sequence and publishing `entries.changed` through the realtime service (depends on T051, T027)
- [ ] T060 [US2] Seed approved toilet locations around a test area in `apps/api/seed/locations.ts` (data-model.md `toilet_location.status`, `toilet_location.address_text`, `toilet_location.geom`) and call it from `apps/api/seed/seed.ts`
- [ ] T061 [P] [US2] Implement `apps/mobile/src/features/logging/place-list.ts` (depends on T052)
- [ ] T062 [US2] Implement `apps/mobile/src/lib/sync/sync-engine.ts` (outbox push, cursor pull, triggers on reconnect, launch, and `entries.changed`) and `apps/mobile/src/lib/sync/index.ts` wired to the session store (depends on T053, T035, T046, T059)
- [ ] T063 [US2] Implement `apps/mobile/src/features/logging/LogEntryDrawer.vue` (full-screen Drawer, rows, selection, full-width Save entry, close control) using `place-list.ts`, the geolocation wrapper, and the nearby API (depends on T054, T061, T058)
- [ ] T064 [US2] Implement `apps/mobile/src/features/logging/UnpinnedDialog.vue` and `apps/mobile/src/stores/add-flow-request.ts` (an intent flag the Map tab reads in User Story 5) (depends on T055)
- [ ] T065 [US2] Wire the Log new entry button into `apps/mobile/src/features/dashboard/TrackerDashboard.vue`: open the drawer, save through the entry repository with `local_entry.location_label` copied at save time, trigger the sync engine, show the Unpinned Location dialog (depends on T063, T064, T049, T062)

**Checkpoint**: Stories 1 and 2 together are the MVP: log with a place, signed out or in, online or off.

---

## Phase 5: User Story 3 - See my pattern on a calendar and a chart (Priority: P2)

**Goal**: A calendar with icon and badge per day, and a line chart with weekly, monthly, and yearly views, both matching the history exactly.

**Independent Test**: Seed entries across days (one day with three), check the calendar marks and badge, switch the chart views, and compare points with the seeded data.

### Tests for User Story 3 (write first, confirm they fail)

- [ ] T066 [P] [US3] Unit tests for calendar aggregation in `apps/mobile/tests/unit/aggregates-calendar.test.ts`: one entry gives an icon, three give a badge of 3, an empty day gives nothing, grouping uses the device's local day (scenarios 1 to 3, SC-010)
- [ ] T067 [P] [US3] Unit tests for chart series in `apps/mobile/tests/unit/aggregates-chart.test.ts`: one point per day for weekly, monthly, and yearly views, zero filled for empty periods, and only these three views exist (scenarios 5 to 7, SC-010)
- [ ] T068 [P] [US3] Component tests for `CalendarCard` in `apps/mobile/tests/component/calendar-card.test.ts`: icon and badge rendering, moving to another month shows that month's marks (scenario 4)
- [ ] T069 [P] [US3] Component tests for `ChartCard` in `apps/mobile/tests/component/chart-card.test.ts`: view toggle, day on the horizontal axis and count on the vertical axis, flat line at zero (scenarios 5 to 7)
- [ ] T070 [P] [US3] End-to-end test in `apps/mobile/tests/e2e/calendar-chart.spec.ts` checking that calendar, chart, and history agree for the same seeded period (scenarios 1 to 7, SC-010)

### Implementation for User Story 3

- [ ] T071 [US3] Implement `apps/mobile/src/features/dashboard/aggregates.ts` (calendar day counts, chart series) (depends on T066, T067, T046)
- [ ] T072 [P] [US3] Implement `apps/mobile/src/features/dashboard/CalendarCard.vue` using the shadcn-vue Calendar with a custom day cell (poop icon and badge) (depends on T068, T071)
- [ ] T073 [P] [US3] Implement `apps/mobile/src/features/dashboard/ChartCard.vue` using the shadcn-vue Chart (Unovis line chart) with the weekly, monthly, and yearly toggle (depends on T069, T071)
- [ ] T074 [US3] Add the calendar and chart cards below the history in `apps/mobile/src/features/dashboard/TrackerDashboard.vue` (depends on T072, T073)

**Checkpoint**: Stories 1 to 3 work independently of the map.

---

## Phase 6: User Story 4 - Find toilets on the map (Priority: P2)

**Goal**: A full-screen map of approved toilets with clustering, search, and a details drawer with the grayed or active "entered here" icon.

**Independent Test**: With seeded approved, pending, and disapproved locations, open the Map tab, zoom, tap a toilet, read its details, search, and log an entry at a toilet to see its icon turn active.

### Tests for User Story 4 (write first, confirm they fail)

- [ ] T075 [P] [US4] Integration tests for `GET /v1/locations?bbox=` in `apps/api/tests/integration/locations-bbox.test.ts`: approved only, inside the box only, at most 5,000 items, 422 on a malformed `bbox` (scenarios 1, 10, and 11; FR-031)
- [ ] T076 [P] [US4] Integration tests for `GET /v1/locations/{id}` in `apps/api/tests/integration/location-details.test.ts`: approved is public, pending or disapproved is visible only to the submitter and admins and 404 otherwise, `enteredHereCount` counts different users with a non-deleted linked entry, `viewerHasEntered`, and at most 5 photos (scenarios 3, 4, and 11; data-model.md `poop_entry.location_id`, `poop_entry.deleted_at`, `toilet_location.status`)
- [ ] T077 [P] [US4] Integration tests for `GET /v1/geocode` in `apps/api/tests/integration/geocode.test.ts` with a fake provider: places plus saved locations by trigram match, cached repeats, one call per second to the provider, 503 `search_unavailable` on failure (scenario 9)
- [ ] T078 [P] [US4] Unit tests for the local "has entered" derivation in `apps/mobile/tests/unit/entered-here.test.ts`: active when the viewer has at least one non-deleted linked entry (signed-in or on the device), grayed otherwise, always grayed for an admin, and the count drop after deleting the last entry (scenarios 5 to 8; FR-035)
- [ ] T079 [P] [US4] Component tests for `MapView` and the details drawer in `apps/mobile/tests/component/map-view.test.ts`: pill search bar with the icon at its right inside, toilet icons for approved only, cluster with a count badge, half-screen details drawer with bidet, floor, nearby, other details, and photos, the "N have entered here" icon is not a button, empty-area message, no-network and permission-denied states (scenarios 1 to 4, 10, and 11)
- [ ] T080 [P] [US4] End-to-end test in `apps/mobile/tests/e2e/map-browse.spec.ts` covering scenarios 1 to 11: zoom clusters and splits, tap opens details, log an entry at a toilet then the icon turns active and N rises, search moves the map

### Implementation for User Story 4

- [ ] T081 [US4] Add `GET /v1/locations` (bbox) to `apps/api/src/routes/locations.ts` and `apps/api/src/services/locations.ts` (depends on T075, T058)
- [ ] T082 [US4] Implement `GET /v1/locations/{id}` in `apps/api/src/routes/locations.ts` and `apps/api/src/services/locations.ts` with visibility rules, the entered-here count, and photo URLs (depends on T076, T081)
- [ ] T083 [US4] Implement `apps/api/src/services/geocoder.ts` (provider interface, Nominatim adapter, cache, one call per second queue, descriptive `User-Agent`) and `apps/api/src/routes/geocode.ts`, using the trigram index on `toilet_location.address_text` (depends on T077, T081)
- [ ] T084 [P] [US4] Implement `apps/mobile/src/lib/local-db/entered-here.ts` (depends on T078, T046)
- [ ] T085 [US4] Implement `apps/mobile/src/features/map/MapView.vue` with the mapcn-vue `Map`, `MapControls`, and `MapClusterLayer` (toilet icon and count badge, falling back to a plain MapLibre symbol layer if the cluster layer cannot show the badge), device-location centering, and the empty, offline, and permission-denied states (depends on T079, T081, T033)
- [ ] T086 [P] [US4] Implement `apps/mobile/src/features/map/SearchBar.vue` (floating pill, full width, search icon at its right inside, submit calls the geocode API and moves the map) (depends on T083)
- [ ] T087 [US4] Implement `apps/mobile/src/features/map/LocationDetailsDrawer.vue` (half-screen drawer) and `EnteredHereIcon.vue` (display only, active or grayed) (depends on T082, T084)
- [ ] T088 [US4] Add map data composables in `apps/mobile/src/features/map/use-map-locations.ts` (bbox query with TanStack Query, `location.approved` events add points to the map) (depends on T085, T035)

**Checkpoint**: The map works with approved locations from the seed.

---

## Phase 7: User Story 5 - Suggest a toilet location (Priority: P3)

**Goal**: Signed-in users add a pin, fill the form, and submit a pending suggestion, with a limit of 5 pending, a grayed button and tooltip at the limit, and photos.

**Independent Test**: As a regular user, suggest locations until the button gray-outs, check the tooltip, then have an admin decide one and see the button return. As an admin, a suggestion is approved at once.

### Tests for User Story 5 (write first, confirm they fail)

- [ ] T089 [P] [US5] Integration tests for `POST /v1/locations` in `apps/api/tests/integration/suggest.test.ts`: a regular user's suggestion is `pending`, an admin's is `approved` with decider fields, the sixth pending returns 409 `suggestion_limit_reached`, 20 parallel requests from one user give exactly 5 successes, the limit is per user, validation of floor, nearby, other details, and photo count, address text falls back to the coordinates (scenarios 5, 6, 11, 12, 15; data-model.md `toilet_location.floor_number`, `toilet_location.nearby`, `toilet_location.other_details`, `toilet_location.address_text`, `toilet_location.status`, `toilet_location.decided_by`, `toilet_location.decided_at`)
- [ ] T090 [P] [US5] Integration tests for `POST /v1/uploads/photos` and photo attachment in `apps/api/tests/integration/uploads.test.ts` against the dev storage: content type and size validation, a real PUT to the presigned URL succeeds with `requestChecksumCalculation: "WHEN_REQUIRED"`, an oversize upload is refused through the signed `ContentLength`, attaching more than 5 photos fails, and unattached uploads are removed by the cleanup job after 24 hours (scenario 8; data-model.md `photo.content_type`, `photo.size_bytes`, `photo.position`, `photo.location_id`, `photo.storage_key`)
- [ ] T091 [P] [US5] Integration tests in `apps/api/tests/integration/suggest-events.test.ts` for `location.submitted`, `quota.changed`, and (for admins) `location.approved`, delivered to the right recipients per `contracts/realtime-events.md` (scenario 14)
- [ ] T092 [P] [US5] Unit tests for the add-flow state machine in `apps/mobile/tests/unit/add-flow.test.ts`: idle, pinning, pinned, form, submitting, cancel from any state, tapping elsewhere moves the pin, and the Unpinned Location request starts it (scenarios 1 to 3, 9)
- [ ] T093 [P] [US5] Component tests for `AddLocationButton` in `apps/mobile/tests/component/add-button.test.ts`: icon sequence toilet-plus, X, checkmark, grayed at 5 pending with a tooltip that closes on tap elsewhere and never starts the flow, normal again when `quota.changed` arrives, never grayed for admins (scenarios 1, 12, 13, 14, 15)
- [ ] T094 [P] [US5] Component tests for `AddLocationForm` in `apps/mobile/tests/component/add-form.test.ts`: fields and full-width Add Location button, only the pin required, photo previews and removal, a failed submit keeps the drawer open with input intact (scenarios 4, 5, 8, 10)
- [ ] T095 [P] [US5] Component tests for the success path in `apps/mobile/tests/component/add-success.test.ts`: toast from the top, search bar, list button, add button, and tab bar return, the toilet is not on the map and shows Pending in the list (scenarios 6 and 7)
- [ ] T096 [P] [US5] End-to-end test in `apps/mobile/tests/e2e/suggest.spec.ts` covering scenarios 1 to 15, including the sign-in prompt when signed out (scenario 9)

### Implementation for User Story 5

- [ ] T097 [US5] Implement `apps/api/src/services/suggestions.ts` (per-user advisory lock, count pending, insert, reverse-geocode text with coordinate fallback, attach photos, admin auto-approval) and `POST /v1/locations` in `apps/api/src/routes/locations.ts` (depends on T089, T083)
- [ ] T098 [US5] Implement `apps/api/src/services/storage.ts` (S3 client with `requestChecksumCalculation: "WHEN_REQUIRED"`, presign with the exact `ContentLength`, object checks), `apps/api/src/routes/uploads.ts`, and `apps/api/src/jobs/cleanup-photos.ts` (depends on T090, T097)
- [ ] T099 [US5] Publish `location.submitted`, `quota.changed`, and `location.approved` from the suggestion service through `apps/api/src/services/realtime.ts`, and keep the `/v1/me` quota correct (depends on T091, T097)
- [ ] T100 [US5] Seed several pending suggestions and one user with 5 pending in `apps/api/seed/locations.ts` (FR-078; data-model.md `toilet_location.status`, `toilet_location.submitted_by`)
- [ ] T101 [US5] Implement `apps/mobile/src/features/map/add-flow.ts` (the state machine, reading the intent flag from `add-flow-request.ts`) (depends on T092, T064)
- [ ] T102 [US5] Implement `apps/mobile/src/features/map/AddLocationButton.vue` (icon changes, grayed state, tooltip, `motion-v`) (depends on T093, T101)
- [ ] T103 [US5] Implement the floating-UI hiding in `apps/mobile/src/features/map/MapView.vue` and `apps/mobile/src/App.vue`: search bar, list button, and tab bar slide out during the add flow and return on cancel or success (FR-004, FR-040) (depends on T101, T037)
- [ ] T104 [US5] Implement `apps/mobile/src/features/map/PinPicker.vue` (tap to place, tap elsewhere to move, centered prompt text) (depends on T101, T085)
- [ ] T105 [US5] Implement `apps/mobile/src/lib/photos.ts` (resize to at most 1600 px on the long side, presign, upload with progress, retries) (depends on T098)
- [ ] T106 [US5] Implement `apps/mobile/src/features/map/AddLocationForm.vue` (full-screen drawer: has-bidet checkbox, floor number, nearby, other details, photo picker, full-width Add Location, validation from the shared schemas) (depends on T094, T105, T018)
- [ ] T107 [US5] Wire submit, the top toast with Sonner, UI restoration, error handling, and quota refresh from `/v1/me` and `quota.changed`, plus the sign-in prompt for signed-out users (depends on T095, T102, T106, T099)

**Checkpoint**: Suggestions work end to end except for admin decisions.

---

## Phase 8: User Story 6 - Browse locations and follow my suggestions (Priority: P3)

**Goal**: A full-screen list drawer with statuses, a details view with a back button, and live status updates.

**Independent Test**: With approved, pending, and disapproved locations, open the list as the submitter and as another user, check what each sees, open a row, go back, and see a status change arrive live.

### Tests for User Story 6 (write first, confirm they fail)

- [ ] T108 [P] [US6] Integration tests for `GET /v1/locations/list` in `apps/api/tests/integration/locations-list.test.ts`: signed out sees approved, a regular user sees approved plus their own in any status, an admin sees all with pending first, cursor paging (scenarios 2 and 9; FR-049)
- [ ] T109 [P] [US6] Component tests for `LocationsListDrawer` in `apps/mobile/tests/component/locations-list.test.ts`: opens full-screen from the circular button left of the search bar, rows show icon, text, and a status label, long text is truncated with an ellipsis and does not push the label out, empty message (scenarios 1, 3, 4, and 8)
- [ ] T110 [P] [US6] Component tests for the details view in `apps/mobile/tests/component/list-details.test.ts`: a row opens details (small map with the pin, bidet, floor, nearby, other details, photos, status) and Back returns to the list at the same scroll position (scenarios 5 and 6)
- [ ] T111 [P] [US6] End-to-end test in `apps/mobile/tests/e2e/locations-list.spec.ts` covering scenarios 1 to 9, including a status change made through the API reaching the open list within 2 seconds (scenario 7)

### Implementation for User Story 6

- [ ] T112 [US6] Implement the list service and `GET /v1/locations/list` in `apps/api/src/services/locations.ts` and `apps/api/src/routes/locations.ts` (depends on T108, T082)
- [ ] T113 [US6] Implement `apps/mobile/src/features/map/LocationsListDrawer.vue` and the circular list button in `MapView.vue` (depends on T109, T112, T085)
- [ ] T114 [US6] Implement the in-drawer details view with the small map and the Back button in `apps/mobile/src/features/map/ListDetailsView.vue` (depends on T110, T113)
- [ ] T115 [US6] Invalidate and refresh the open list on `location.submitted`, `location.decided`, and `location.approved` events in `apps/mobile/src/lib/query.ts` (FR-052) (depends on T113, T035)

**Checkpoint**: Users can follow their suggestions.

---

## Phase 9: User Story 7 - Admin approves or disapproves suggestions (Priority: P3)

**Goal**: Admins see check and X buttons on pending rows. A confirmation dialog with a 10 second countdown applies a decision only if confirmed in time.

**Independent Test**: With several pending suggestions, as an admin confirm, cancel, and let the countdown run out for each action, and check the status, the map, and the counts. With two admins, the second sees "already decided".

### Tests for User Story 7 (write first, confirm they fail)

- [ ] T116 [P] [US7] Integration tests for `POST /v1/locations/{id}/decision` in `apps/api/tests/integration/decision.test.ts`: admin only (403 otherwise, 401 signed out), approve and disapprove set `toilet_location.status`, `toilet_location.decided_by`, and `toilet_location.decided_at`, only a pending row changes, two concurrent decisions give exactly one success and one 409 `already_decided`, and events `location.decided`, `location.approved`, and `quota.changed` are delivered (scenarios 9, 10, 11)
- [ ] T117 [P] [US7] Integration tests in `apps/api/tests/integration/role-guard.test.ts` that every admin route (`decision` and the analytics routes) rejects regular and signed-out callers (SC-018, FR-029)
- [ ] T118 [P] [US7] Component tests for `ReviewDialog` in `apps/mobile/tests/component/review-dialog.test.ts` with a fake clock: names the location and the action, shows Proceed, Cancel, and a progress bar from 10 seconds, Proceed applies, Cancel changes nothing, reaching zero closes the dialog and cancels, only one dialog at a time, signing out closes it, backgrounding does not stop the countdown (scenarios 4 to 8; FR-054 to FR-058; SC-013)
- [ ] T119 [P] [US7] Component tests for the admin list rows in `apps/mobile/tests/component/admin-rows.test.ts`: pending rows have check and X, decided rows have only a status label, regular and signed-out users never see the buttons (scenarios 1 to 3)
- [ ] T120 [P] [US7] End-to-end test in `apps/mobile/tests/e2e/admin-review.spec.ts` with two browser contexts covering scenarios 1 to 11: confirm, cancel, and timeout paths, the submitter's list and the map update within 2 seconds, and the second admin sees "already decided" (SC-007, SC-012)

### Implementation for User Story 7

- [ ] T121 [US7] Implement `apps/api/src/services/decisions.ts` (one conditional update on `toilet_location.status = 'pending'`, set decider fields, publish events) and `POST /v1/locations/{id}/decision` behind `requireAdmin` (depends on T116, T117, T022, T099)
- [ ] T122 [US7] Implement `apps/mobile/src/features/map/ReviewDialog.vue` (Alert Dialog, Progress countdown from an injectable clock, one open at a time) (depends on T118)
- [ ] T123 [US7] Add the check and X buttons to admin rows in `LocationsListDrawer.vue`, call the decision API, show the "already decided" and offline messages (depends on T119, T122, T121, T113)
- [ ] T124 [US7] Seed admin review data (pending suggestions from two different users) in `apps/api/seed/locations.ts` for quickstart story 7 (depends on T100)

**Checkpoint**: Suggestions can be approved or disapproved.

---

## Phase 10: User Story 8 - Admin sees how the app is used (Priority: P3)

**Goal**: The admin Dashboard shows four counts, a registered-users line chart, and an active-users bar chart.

**Independent Test**: Seed accounts, activity, and locations with known dates, sign in as an admin, and compare every figure with the seeds.

### Tests for User Story 8 (write first, confirm they fail)

- [ ] T125 [P] [US8] Integration tests for `POST /v1/activity` in `apps/api/tests/integration/activity.test.ts`: one row per user per UTC day, repeats change nothing, pings in the future or older than 7 days are rejected, offline pings with their original time count for that day (data-model.md `activity_record.user_id`, `activity_record.day`; FR-066)
- [ ] T126 [P] [US8] Integration tests for the analytics routes in `apps/api/tests/integration/analytics.test.ts`: summary counts match seeded data, the registered-users running total and active-users series for day (30 days), month (12 months), and year, UTC boundaries, zero periods, admin only, only counts are returned, a deleted account no longer counts (scenarios 3 to 7, 10; SC-014)
- [ ] T127 [P] [US8] Unit tests for activity pings in `apps/mobile/tests/unit/activity.test.ts`: a ping on open, on return from the background, and on sign-in, queued in `activity_outbox` when offline and sent later (data-model.md `activity_outbox.day`, `activity_outbox.sent`)
- [ ] T128 [P] [US8] Component tests for `AdminDashboard` in `apps/mobile/tests/component/admin-dashboard.test.ts`: four counts, the line chart, the bar chart with day, month, and year views, zero-value empty states, no tracker views, a regular user never gets it (scenarios 1, 2, 5, 6, 7, 9, 11)
- [ ] T129 [P] [US8] End-to-end test in `apps/mobile/tests/e2e/admin-dashboard.spec.ts` covering scenarios 1 to 11, including that a new suggestion moves "current suggested locations" within a minute and that only counts are shown (SC-014, SC-015)

### Implementation for User Story 8

- [ ] T130 [US8] Implement `apps/api/src/routes/activity.ts` and `apps/api/src/services/activity.ts` (depends on T125)
- [ ] T131 [US8] Implement `apps/api/src/services/analytics.ts` (SQL with `generate_series`, 30 second in-memory cache) and `apps/api/src/routes/analytics.ts` for `/v1/admin/analytics/summary`, `/registered-users`, and `/active-users` behind `requireAdmin` (depends on T126, T130)
- [ ] T132 [US8] Implement `apps/mobile/src/lib/activity.ts` (visibility and app-focus triggers, outbox, resend) (depends on T127, T031)
- [ ] T133 [US8] Implement `apps/mobile/src/features/dashboard/AdminDashboard.vue`, `StatCard.vue`, `RegisteredUsersChart.vue`, and `ActiveUsersChart.vue`, refetching every 30 seconds and on pending-count events, and route admins to it in `DashboardView.vue` (depends on T128, T131, T049)
- [ ] T134 [US8] Seed analytics demo data (accounts with spread-out creation dates and activity records) in `apps/api/seed/analytics.ts` for development and the end-to-end test (data-model.md `activity_record.day`)

**Checkpoint**: Admins can see usage.

---

## Phase 11: User Story 9 - Settings, account, and appearance (Priority: P3)

**Goal**: Settings list, dark mode, account settings, delete account, forgot password, and the sign-in carry-over and sign-out behavior.

**Independent Test**: Flip dark mode and restart, sign up with local entries, sign out, request and complete a password reset, and delete an account, as a regular user and as an admin.

### Tests for User Story 9 (write first, confirm they fail)

- [ ] T135 [P] [US9] Integration tests for account deletion effects in `apps/api/tests/integration/account-deletion.test.ts`: entries and activity cascade, suggested locations stay with `toilet_location.submitted_by` null, entered-here numbers drop, sessions are revoked, the password is required, admins are refused with 403 (scenarios 11 to 14; FR-075; SC-019)
- [ ] T136 [P] [US9] Component tests for the Settings view in `apps/mobile/tests/component/settings-view.test.ts`: signed-in list shows Account settings, dark mode switch, and a full-width Logout, signed-out shows Sign in and Sign up instead of Logout, dark mode switch applies immediately and persists in `app_setting` (scenarios 3, 4, 5)
- [ ] T137 [P] [US9] Unit tests for the session lifecycle in `apps/mobile/tests/unit/session-lifecycle.test.ts`: on sign-in every `local_entry.owner_id` null becomes the user and `pending`, pushed once with none lost or duplicated, a second sign-in adds nothing twice, sign-out warns with the pending count, then removes the user's rows and keeps unowned rows (scenarios 6 and 7; SC-004; FR-026; FR-076)
- [ ] T138 [P] [US9] Component tests for `AccountSettings` in `apps/mobile/tests/component/account-settings.test.ts`: change display name and password, Delete account with a confirmation and cancel, offline message, no Delete action for an admin (scenarios 8, 11, 12, 13)
- [ ] T139 [P] [US9] Component tests for the Forgot password screens in `apps/mobile/tests/component/forgot-password.test.ts`: the same message whether or not an account exists, used and expired link messages (scenarios 15 to 17)
- [ ] T140 [P] [US9] End-to-end test in `apps/mobile/tests/e2e/settings-account.spec.ts` covering scenarios 3 to 17 with Mailpit: reset email, API-hosted reset page, new password works, old one fails, link reuse is rejected, account deletion, and signup after deletion with the same email (scenario 14)

### Implementation for User Story 9

- [ ] T141 [US9] Implement `apps/mobile/src/features/settings/SettingsView.vue` (list, dark mode switch, full-width Logout or Sign in and Sign up row) (depends on T136, T039)
- [ ] T142 [US9] Implement dark mode persistence in `apps/mobile/src/lib/theme.ts` using `app_setting`, applied to the shadcn-vue theme tokens (FR-071) (depends on T136, T040)
- [ ] T143 [US9] Implement `apps/mobile/src/features/settings/AccountSettings.vue` (display name, password change, Delete account dialog with password, hidden for admins) (depends on T138, T135)
- [ ] T144 [US9] Implement `apps/mobile/src/features/auth/ForgotPasswordView.vue` and the link from the sign-in form (the reset link opens the API-hosted page from T029) (depends on T139, T029)
- [ ] T145 [US9] Implement `apps/mobile/src/lib/sync/session-lifecycle.ts` (carry-over on sign-in, sign-out purge and warning dialog) and wire it into the session store (depends on T137, T062)

**Checkpoint**: All user stories are complete.

---

## Phase 12: Polish & Cross-Cutting Concerns

- [ ] T146 [P] Add Playwright checks for layout at 360 px wide with no sideways scroll on every screen in `apps/mobile/tests/e2e/layout.spec.ts` (SC-009, FR-001)
- [ ] T147 [P] Add performance checks: the map with 5,000 locations stays responsive (SC-008) in `apps/mobile/tests/e2e/perf-map.spec.ts`, logging shows in under 1 second (SC-001), and the admin Dashboard loads in under 3 seconds (SC-015) in `apps/api/tests/integration/perf.test.ts`
- [ ] T148 [P] Accessibility pass: 44 px touch targets, labels on icon buttons, focus handling in drawers and dialogs, reduced-motion behavior test in `apps/mobile/tests/component/a11y.test.ts`
- [ ] T149 Security review: confirm each admin route has a role test, rate limits on auth routes are on, CORS is restricted, Tauri capabilities are least-privilege, and no secrets are committed; record findings in `specs/001-poop-tracker-toilet-finder/research.md` section 9
- [ ] T150 Verify native builds on an Android device or emulator (SQL plugin, geolocation, store, photo picker, deep behavior of the tab bar and drawers) and list any iOS follow-up that needs macOS in `README.md`
- [ ] T151 Update `specs/001-poop-tracker-toilet-finder/research.md` (section 2.1 migrations run from JavaScript, section 3.2 API-hosted reset page, final dependency list) and `README.md` so they match what was built
- [ ] T152 Run the whole `quickstart.md` validation end to end against a fresh `pnpm env:reset`, fix any gaps, and tick each scenario
- [ ] T153 Check the scenario coverage table in `specs/001-poop-tracker-toilet-finder/tasks.md` against the test files under `apps/api/tests` and `apps/mobile/tests`, and confirm every acceptance scenario has a passing test (Principle III)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies. T016 (Android spike) should finish before T031.
- **Foundational (Phase 2)**: depends on Setup. Blocks every story.
- **User Stories (Phases 3 to 11)**: all depend on Foundational.
- **Polish (Phase 12)**: depends on the stories you ship.

### User Story Dependencies

- **US1 (P1)**: starts after Foundational. Its Log new entry button is wired in US2.
- **US2 (P1)**: starts after Foundational and uses US1's repository and Dashboard (T046, T049).
- **US3 (P2)**: needs US1's repository (T046) and Dashboard (T049).
- **US4 (P2)**: needs Foundational and the nearby route from US2 (T058). Its entered-here icon is fed by US2 entries.
- **US5 (P3)**: needs US4's map (T085) and the Unpinned Location request from US2 (T064).
- **US6 (P3)**: needs US4's map and US5's suggestions (T082, T097).
- **US7 (P3)**: needs US6's list (T113) and US5's events (T099).
- **US8 (P3)**: needs Foundational and the realtime service. It is independent of US5 to US7 apart from the pending count shown on the admin Dashboard.
- **US9 (P3)**: needs Foundational and the sync engine from US2 (T062) for the carry-over.

### Within Each User Story

- Test tasks first, and each MUST fail for the expected reason before its implementation task is started.
- API routes and services before the screens that call them.
- Repositories and helpers before components.
- Story complete before its checkpoint is signed off.

### Parallel Opportunities

- Setup tasks marked [P] (T002 to T005, T007 to T009, T012, T013, T015) can run in parallel.
- In Foundational, the test tasks T017, T019, T021, T025, T026, T030, T032, T034, T036, T038 and T040 can run in parallel with each other.
- Within a story, all [P] test tasks can run in parallel.
- After Foundational, US1 and US8 can run in parallel with different people, and US3 can start as soon as US1's repository is ready.

---

## Parallel Example: User Story 2

```bash
# All tests for User Story 2 together (each in its own file):
Task: "Integration tests for GET /v1/locations/nearby in apps/api/tests/integration/nearby.test.ts"
Task: "Integration tests for the entries routes in apps/api/tests/integration/entries.test.ts"
Task: "Unit tests for the place list builder in apps/mobile/tests/unit/place-list.test.ts"
Task: "Unit tests for the sync engine in apps/mobile/tests/unit/sync-engine.test.ts"
Task: "Component tests for the drawer in apps/mobile/tests/component/log-entry-drawer.test.ts"

# Then the API tasks that have no shared files:
Task: "Implement the nearby service and route in apps/api/src/services/locations.ts"
Task: "Implement the entries service and routes in apps/api/src/services/entries.ts"
```

---

## Implementation Strategy

### MVP first (User Stories 1 and 2)

1. Complete Phase 1 and Phase 2.
2. Complete Phase 3 (US1) and Phase 4 (US2).
3. **Stop and validate**: run quickstart stories 1 and 2, offline and signed in.
4. Demo the tracker.

### Incremental delivery

1. Setup and Foundational give a running app shell, sign-in, and API.
2. Add US1 and US2 for the MVP.
3. Add US3 for insight, then US4 for the map.
4. Add US5, US6, and US7 for the suggestion pipeline. The approval step completes the loop.
5. Add US8 and US9 in either order.
6. Finish with Polish, including the Android check and the full quickstart run.

### Parallel team strategy

1. One person does Setup and the shared package, then pairs on Foundational.
2. After Foundational: one person on US1 then US3, one on US2, one on the API half of US4 and US5, and one on US8.

---

## Notes

- [P] tasks are in different files and have no dependency on an unfinished task.
- Each story ends at a checkpoint that can be validated alone.
- Commit after each task with a `commit-format` subject and a branch named from the task id.
- Avoid vague tasks, two tasks editing the same file at once, and story dependencies that break independence.
