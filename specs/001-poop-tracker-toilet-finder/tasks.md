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

- **Branches and commits**: each task is one pull request. Task `T013` uses a branch such as `chore/task-012`, where the type matches the task's intent (`feature`, `fix`, `test`, `docs`, `build`, `ci`, or `chore`), cut from `staging` (constitution, Development Workflow). The `staging` branch exists (created from `main` on 2026-12-24). Commit subjects follow the `commit-format` skill. One intent per commit.
- **Test-first**: for every implementation task, its test task MUST exist, fail for the expected reason, and then pass.
- **Dependencies**: any new dependency needs its justification in the pull request (research.md section 7 has the approved list).
- **Spikes**: any throwaway spike is deleted or rewritten test-first before merging.

## Scenario coverage

Every acceptance scenario in spec.md maps to at least one test task below. The scenario numbers are in each test task's description.

| Story | Scenarios | Covered by |
|-------|-----------|-----------|
| US1 | 1 to 7 | T044 to T047, and scenario 1 also by T061 and User Story 2's tests |
| US2 | 1 to 16 | T053 to T061, with the Map and add-flow parts of scenarios 7, 9, and 16 finished in T085 and T101 |
| US3 | 1 to 7 | T071 to T075 |
| US4 | 1 to 11 | T080 to T085 |
| US5 | 1 to 15 | T094 to T101 |
| US6 | 1 to 9 | T114 to T117 |
| US7 | 1 to 11 | T122 to T126 |
| US8 | 1 to 11 | T131 to T135 |
| US9 | 1 to 17 | T141 to T146, plus T039 (scenarios 1 and 2), T041 (scenarios 9 and 10 in the UI), T021 (scenarios 10 and 15 to 17 at the API level), and T030 (scenarios 15 to 17 at the reset page) |

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Workspace, tooling, scaffolds, and the Docker environment.

- [X] T001 Create the pnpm workspace root: `package.json` (scripts `env:up`, `env:down`, `env:reset`, `lint`, `typecheck`, `test`, `test:integration`, `test:e2e`, `dev:web`, `dev:tauri`, `dev:android`), `pnpm-workspace.yaml`, `tsconfig.base.json` (strict), `typecheck` running `vue-tsc --noEmit` for `apps/mobile` and `tsc --noEmit` for `apps/api` and `packages/shared`, `.nvmrc` (Node 24), `.gitignore`
- [X] T002 [P] Configure linting and formatting: `eslint.config.js` (flat config, `eslint-plugin-vue`, `typescript-eslint`), `.prettierrc`, `.editorconfig`
- [X] T003 [P] Scaffold `packages/shared` with `package.json`, `tsconfig.json`, `vitest.config.ts`, and an empty `src/index.ts`
- [X] T004 [P] Scaffold `apps/api` with `package.json` (Hono, `@hono/zod-openapi`, `@hono/node-server`, Better Auth, Drizzle, `postgres`, Nodemailer, AWS SDK S3 client and presigner, Pino), `tsconfig.json`, `vitest.config.ts`, `drizzle.config.ts`
- [X] T005 [P] Scaffold `apps/mobile` with Vite, Vue 3, TypeScript, Vue Router, Pinia, TanStack Query, Tailwind CSS 4: `package.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/App.vue`, `src/styles/main.css`
- [X] T006 Initialize Tauri 2 in `apps/mobile/src-tauri` (`Cargo.toml`, `tauri.conf.json`, `src/lib.rs`) and register the `sql` (sqlite feature), `geolocation`, and `store` plugins with least-privilege capabilities in `capabilities/default.json`.
- [X] T007 [P] Initialize shadcn-vue (`apps/mobile/components.json`) and add the components Drawer, Dialog, Alert Dialog, Tooltip, Progress, Calendar, Range Calendar, Chart, Sonner, Switch, Checkbox, Input, Textarea, Label, Form, Badge, Scroll Area, Skeleton under `apps/mobile/src/components/ui/`
- [X] T008 [P] Add the mapcn-vue map components with `npx shadcn-vue@latest add https://mapcn-vue.com/r/map.json` into `apps/mobile/src/components/ui/map/`
- [X] T009 [P] Install `motion-v`, VeeValidate, Zod, date-fns, and `@sqlite.org/sqlite-wasm` in `apps/mobile/package.json`
- [X] T010 Write `docker-compose.yml` with `postgres` (PostGIS image), `s3` (`cgr.dev/chainguard/minio:latest`, `user: "0:0"`, no container healthcheck), `mailpit`, and `api` (source mounted, restarts on change), plus `docker/postgres/init/01-extensions.sql` (`postgis`, `pg_trgm`) and `docker/api.Dockerfile`
- [X] T011 Write `scripts/env.sh` and wire the root scripts `env:up`, `env:down`, `env:reset` (reset drops volumes, starts services, waits for `/minio/health/live`, creates the photo bucket, applies migrations, runs the seed) per FR-077 and FR-079
- [X] T012 [P] Add configurable dev networking so phones and emulators can reach the services: `.env.example` with `API_BASE_URL` (`http://localhost:8787` for the browser, `http://10.0.2.2:8787` for the Android emulator, the host's LAN address for a phone) and `S3_PUBLIC_ENDPOINT` (the address clients use to reach storage, applied when signing presigned URLs), `VITE_API_BASE_URL` read by the app. The README section for this is written in the README task (T016), and the debug-only Android cleartext config is added in the Android initialization task (T017) because it needs the generated Android project (depends on T010)
- [X] T013 [P] Configure test runners: `apps/mobile/vitest.config.ts` (happy-dom), `apps/mobile/playwright.config.ts` (browser build, 360 px mobile viewport, fake geolocation), and `apps/api/vitest.config.ts` (single worker, shared database)
- [X] T014 [P] Configure Rust checks: `apps/mobile/src-tauri/rustfmt.toml`, `clippy` set to deny warnings, and root scripts `lint:rust` and `test:rust`
- [X] T015 Define the CI pipeline in `.github/workflows/ci.yml` running lint, typecheck, unit, integration (services from `docker-compose.yml`), and Playwright tests on every pull request. It assumes GitHub Actions, and research.md section 9 says the provider is not decided, so adjust if another one is chosen
- [X] T016 [P] Write `README.md` with prerequisites, the commands to start, stop, and reset the environment, the test commands, the seed accounts, and the service ports (FR-080)
- [X] T017 Initialize the mobile targets and spike on a real Android device. First run `pnpm tauri android init` in `apps/mobile` (needs the Android NDK and `NDK_HOME`), add the Android GPS `uses-feature` entry to the generated manifest, add `apps/mobile/src-tauri/gen/android/app/src/debug/res/xml/network_security_config.xml` allowing cleartext HTTP to the dev hosts in debug builds only, and where macOS is available run `pnpm tauri ios init` and add `NSLocationWhenInUseUsageDescription` to `Info.plist` (research.md section 2.5). Then spike on a real Android device: confirm the Tauri SQL plugin (sqlite), geolocation, and store plugins work, and record the result in `specs/001-poop-tracker-toilet-finder/research.md` section 2.1. Delete any spike code before merging (constitution Principle II)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared schemas, database, accounts, realtime, local database, app shell, and sign-in. No user story starts before this phase is done.

**CRITICAL**: Every story depends on this phase.

### Shared package

- [X] T018 [P] Write failing tests for the shared schemas in `packages/shared/tests/schemas.test.ts`: `NewLocation` bounds (data-model.md `toilet_location.floor_number`, `toilet_location.nearby`, `toilet_location.other_details`, `toilet_location.geom`), `NewEntry` rule that `locationId` is required exactly when `placeKind` is `location` (data-model.md `poop_entry.place_kind`, `poop_entry.location_id`), and the limits constants
- [X] T019 Implement `packages/shared/src/limits.ts` (suggestion limit 5, photo count 5, photo size 5 MB, nearby limit 10, ping interval 25 s, watchdog 60 s), `src/enums.ts`, and `src/schemas/` (`location.ts`, `entry.ts`, `analytics.ts`, `errors.ts`, `me.ts`) matching `contracts/openapi.yaml` and citing data-model.md for every constrained field, then export them from `src/index.ts` (depends on T018)

### API foundation

- [X] T020 [P] Implement `apps/api/src/lib/config.ts`, `logger.ts` (Pino), `clock.ts` (injectable), and `errors.ts` with the error codes from `contracts/openapi.yaml`
- [X] T021 [P] Write failing tests in `apps/api/tests/integration/auth.test.ts` for Better Auth: sign-up always creates `user.role = user` even when the request sends `role` (FR-028), a bearer token is returned on sign-up and sign-in, 401 without a token, 403 for a regular user on an admin route (FR-029), a reset request gives the same answer for known and unknown emails, the reset link lives 3600 seconds and works once (FR-073), admin accounts cannot be deleted while others can (FR-075), an `optionalUser` route works with and without a token, and a CORS preflight from an allowed origin succeeds while a disallowed origin is refused. These tests need the tables, so they pass after the migration in the schema task below
- [X] T022 Implement `apps/api/src/auth/auth.ts` (email and password, bearer plugin, `role` additional field with `input: false`, `resetPasswordTokenExpiresIn: 3600`, `deleteUser` with a `beforeDelete` that blocks admins), `apps/api/src/auth/mailer.ts` (Nodemailer SMTP), and `apps/api/src/auth/roles.ts` (`requireUser`, `requireAdmin`, and `optionalUser`, which attaches the user when a valid token is sent and lets the request through without one). Set `trustedOrigins` from `ALLOWED_ORIGINS` (the dev browser origin plus the Tauri webview origins `tauri://localhost`, `http://tauri.localhost`, and `https://tauri.localhost`). First create `apps/api/src/db/client.ts` (postgres.js with Drizzle) and empty `apps/api/src/db/schema.ts` and `auth-schema.ts` files, then generate the Better Auth tables with `pnpm exec @better-auth/cli generate` into `apps/api/src/db/auth-schema.ts`. Cover data-model.md fields `user.role` and `user.email` (depends on T021, T020)
- [X] T023 [P] Write failing integration tests for the database constraints in `apps/api/tests/integration/schema.test.ts`: `toilet_location.decided_at` is null exactly when `toilet_location.status` is `pending`, `toilet_location.floor_number` range, `photo.position` unique per location and limited to 0 through 4, `photo.size_bytes` and `photo.content_type`, `poop_entry.location_id` required exactly when `poop_entry.place_kind` is `location`, and `activity_record` primary key (data-model.md)
- [X] T024 Implement the domain tables in `apps/api/src/db/schema.ts` (re-exporting the Better Auth tables from `auth-schema.ts`), create the migration in `apps/api/drizzle/` with `drizzle-kit generate`, and apply it. Cover data-model.md fields `toilet_location.geom`, `toilet_location.address_text`, `toilet_location.has_bidet`, `toilet_location.floor_number`, `toilet_location.nearby`, `toilet_location.other_details`, `toilet_location.status`, `toilet_location.submitted_by`, `toilet_location.decided_by`, `toilet_location.decided_at`, `photo.location_id`, `photo.uploader_id`, `photo.storage_key`, `photo.content_type`, `photo.size_bytes`, `photo.position`, `poop_entry.id`, `poop_entry.user_id`, `poop_entry.logged_at`, `poop_entry.place_kind`, `poop_entry.location_id`, `poop_entry.deleted_at`, `poop_entry.change_seq`, `activity_record.user_id`, `activity_record.day`. Add the spatial, trigram, and sync indexes from data-model.md (depends on T023, T022)
- [X] T025 Implement `apps/api/src/app.ts` (`OpenAPIHono` with `defaultHook` returning 422 `validation_failed`, mount Better Auth at `/api/auth/*`, `app.doc('/openapi.json')` on the original instance, chain `.openapi(...)` routes before plain routes) and `apps/api/src/server.ts` (`@hono/node-server`), add the Hono CORS middleware using `ALLOWED_ORIGINS`, and a `GET /v1/me` route returning role and suggestion quota (depends on T024, T022, T020)
- [X] T026 [P] Write a contract test harness in `apps/api/tests/contract/openapi.test.ts` that loads `contracts/openapi.yaml` and validates real responses against it with Ajv and the `yaml` package, plus a check that the served `/openapi.json` covers every path in the contract
- [X] T027 [P] Write failing integration tests in `apps/api/tests/integration/events.test.ts` for `GET /v1/events` per `contracts/realtime-events.md`: 401-free anonymous stream gets only public events, signed-in stream gets its own events, a `ping` event arrives at least every 30 seconds (interval configurable in tests), NOTIFY reaches the client within 2 seconds, and the LISTEN connection is released after the client leaves
- [X] T028 Implement `apps/api/src/services/realtime.ts` (publish with `pg_notify` inside the transaction, listen, filter by recipient, using `optionalUser` so anonymous streams get only public events) and `apps/api/src/routes/events.ts` (`streamSSE`, `ready` and `ping` events, `onAbort` cleanup) (depends on T027, T025)
- [X] T029 Write `apps/api/seed/seed.ts` creating `user@poopal.test`, `user2@poopal.test`, and `admin@poopal.test` through Better Auth (admin role set directly in the database), and wire it into `pnpm env:reset` (FR-078)
- [X] T030 [P] Write failing integration tests for the reset page in `apps/api/tests/integration/reset-page.test.ts`: the page renders for a valid token, its form posts to `/api/auth/reset-password` and shows success, a used or expired token shows a clear error with a way to request a new link, and a missing token shows an error (US9 scenarios 15 to 17 at the page level)
- [X] T031 [P] Implement the reset page in `apps/api/src/routes/reset-page.tsx` (a minimal HTML form served by the API that posts to `/api/auth/reset-password`, since a mobile deep link would need another plugin) (depends on T030, T022)

### App foundation

- [X] T032 [P] Write failing tests for the local database in `apps/mobile/tests/unit/local-db.test.ts` on the WebAssembly executor: migrations create `local_entry`, `sync_meta`, `activity_outbox`, and `app_setting`, and enforce `local_entry.sync_state` values and the place and location rule (data-model.md `local_entry.place_kind`, `local_entry.location_id`)
- [X] T033 Implement `apps/mobile/src/lib/local-db/` with `executor.ts` (the `SqlExecutor` interface with `execute` and `select`), `tauri-executor.ts` (`@tauri-apps/plugin-sql`), `wasm-executor.ts` (`@sqlite.org/sqlite-wasm`), and `index.ts` (picks the executor with `isTauri()`) (depends on T032, T017)
- [X] T034 Implement the local migrations in `apps/mobile/src/lib/local-db/migrations/001_init.sql` and `apps/mobile/src/lib/local-db/migrations.ts`, run from JavaScript through the executor so tests run the same SQL. Cover data-model.md fields `local_entry.id`, `local_entry.owner_id`, `local_entry.logged_at`, `local_entry.place_kind`, `local_entry.location_id`, `local_entry.location_label`, `local_entry.sync_state`, `local_entry.deleted_at`, `local_entry.server_seq`, `activity_outbox.day`, `activity_outbox.sent` (depends on T032, T033)
- [X] T035 [P] Write failing tests in `apps/mobile/tests/unit/api-client.test.ts` for the API client and token storage: bearer header added when signed in, `set-auth-token` saved, 401 clears the session, offline detection
- [X] T036 Implement `apps/mobile/src/lib/api-client.ts`, `auth-client.ts` (Better Auth Vue client with bearer), `token-storage.ts` (Tauri store with `localStorage` fallback in the browser), `network.ts`, `clock.ts` (injectable), and `geolocation.ts` (plugin on device, `navigator.geolocation` in the browser, `?pos=lat,lng` override) and read the API base URL from `VITE_API_BASE_URL` (depends on T035, T012)
- [X] T037 [P] Write failing tests in `apps/mobile/tests/unit/realtime.test.ts`: event parsing, `ping` ignored, 60 seconds of silence triggers a reconnect (fake clock), backoff from 1 to 30 seconds, and a refetch callback runs after each reconnect
- [X] T038 Implement `apps/mobile/src/lib/realtime.ts` (`fetch` stream reader) and `apps/mobile/src/lib/query.ts` (TanStack Query client plus event-to-invalidation wiring) (depends on T037, T036)
- [X] T039 [P] Write failing component tests in `apps/mobile/tests/component/tab-bar.test.ts` for the floating pill tab bar: three tabs Dashboard, Map, Settings at the bottom center, the active tab highlighted, tapping a tab opens its screen (covers US9 scenarios 1 and 2, FR-002)
- [X] T040 Implement `apps/mobile/src/router.ts` (hash history, three tab routes), `apps/mobile/src/App.vue`, `apps/mobile/src/components/TabBar.vue` (`motion-v` with `layoutId` for the active pill), and placeholder views for Dashboard, Map, and Settings (depends on T039)
- [X] T041 [P] Write failing component tests in `apps/mobile/tests/component/auth-forms.test.ts` for the sign-in and sign-up forms: validation with the shared schemas, error messages, signed-in state in the session store with the role (covers US9 scenarios 9 and 10 at the UI level, FR-072)
- [X] T042 Implement `apps/mobile/src/features/auth/` (`SignInView.vue`, `SignUpView.vue`, `session.ts` Pinia store with role, route guards that only hide admin screens) (depends on T041, T036, T040)
- [X] T043 [P] Define the monochrome theme tokens (light and dark) in `apps/mobile/src/styles/theme.css`, the reduced-motion helper in `apps/mobile/src/lib/motion.ts`, and safe-area and 44 px touch-target utilities (FR-001, FR-003, FR-004)

**Checkpoint**: Foundation ready. Stories can start.

---

## Phase 3: User Story 1 - Log poops and see how many I have had (Priority: P1) 🎯 MVP

**Goal**: The tracker Dashboard: a count card, period selection, history, delete, and storage that survives restarts, with no account needed.

**Independent Test**: Seed entries through the entry repository, switch the period through each option, and check the card and history agree. Reload offline and confirm the entries remain. Scenario 1 (the Log new entry flow) is exercised end to end by User Story 2's tests.

### Tests for User Story 1 (write first, confirm they fail)

- [X] T044 [P] [US1] Unit tests for period utilities in `apps/mobile/tests/unit/period.test.ts`: Today, This week (locale first weekday), This month, This year, custom range with both end days included, and an end date before the start date is invalid (scenarios 2 and 3)
- [X] T045 [P] [US1] Unit tests for the entry repository in `apps/mobile/tests/unit/entry-repo.test.ts` on the WebAssembly executor: insert with a place, owner filtering (null versus a user id), delete, count and list for a period newest first, place label per row (scenarios 4, 6, and 7; data-model.md `local_entry.owner_id`, `local_entry.place_kind`, `local_entry.location_label`)
- [X] T046 [P] [US1] Component tests for the tracker Dashboard in `apps/mobile/tests/component/dashboard-tracker.test.ts`: card and history follow the period (scenario 2), custom range (scenario 3), empty state pointing to Log new entry (scenario 5), delete lowers the count (scenario 6), rows show Home, Unpinned Location, or the toilet name (scenario 7)
- [X] T047 [P] [US1] End-to-end test in `apps/mobile/tests/e2e/tracker.spec.ts`: seed entries, check every period option, reload the page offline and confirm the entries remain (scenarios 2 to 5)

### Implementation for User Story 1

- [X] T048 [US1] Implement `apps/mobile/src/features/dashboard/period.ts` (depends on T044)
- [X] T049 [US1] Implement `apps/mobile/src/lib/local-db/entry-repo.ts` (insert, delete, list, count, owner filter) (depends on T045, T033)
- [X] T050 [P] [US1] Implement `apps/mobile/src/features/dashboard/SummaryCard.vue` and `PeriodSelector.vue` (This year, This month, This week, Today, Specific range with two native date inputs, which give phones their own date pickers and are simpler to test than the Range Calendar) (depends on T048)
- [X] T051 [P] [US1] Implement `apps/mobile/src/features/dashboard/HistoryList.vue` with place labels, delete, and the empty state (depends on T049)
- [X] T052 [US1] Implement `apps/mobile/src/features/dashboard/TrackerDashboard.vue` composing the card, period selector, and history, and `apps/mobile/src/features/dashboard/DashboardView.vue` that renders the tracker for non-admins (admin analytics arrive in User Story 8), with the Log new entry button placed and wired in User Story 2 (depends on T050, T051, T040)

**Checkpoint**: The tracker works with seeded data, offline, with no account.

---

## Phase 4: User Story 2 - Say where I pooped when I log (Priority: P1) 🎯 MVP

**Goal**: Log new entry opens the place drawer (Home, Unpinned Location, then the nearest approved toilets), saves one entry, and for signed-in users syncs it to the account even after being offline.

**Independent Test**: With seeded approved toilets around a fake position, open the drawer, check the order, save one entry of each kind, check history and the toilet's "entered here" number, and the Unpinned Location dialog. Repeat signed in with the network off, then on.

### Tests for User Story 2 (write first, confirm they fail)

- [X] T053 [P] [US2] Integration and contract tests for `GET /v1/locations/nearby` in `apps/api/tests/integration/nearby.test.ts`: approved only, nearest first, at most 10, public, 422 on bad input, and the position is not stored (SC-017; data-model.md `toilet_location.geom`, `toilet_location.status`)
- [X] T054 [P] [US2] Integration tests for `PUT /v1/entries/{id}`, `DELETE /v1/entries/{id}`, and `GET /v1/entries/changes` in `apps/api/tests/integration/entries.test.ts`: idempotent create (201 then 200), a deleted id is not revived, `locationId` required exactly for `placeKind` `location` and must be approved, `loggedAt` not more than 5 minutes ahead, tombstones in the changes feed, cursor paging, one user cannot see another's entries, 401 without a token (FR-025; data-model.md `poop_entry.id`, `poop_entry.logged_at`, `poop_entry.place_kind`, `poop_entry.location_id`, `poop_entry.deleted_at`, `poop_entry.change_seq`)
- [X] T055 [P] [US2] Unit tests for the place list builder in `apps/mobile/tests/unit/place-list.test.ts`: Home first and Unpinned Location second always, up to 10 nearest approved toilets after them, a short note and only the two placeholders when location is unavailable, nothing is nearby, or the network is down (scenarios 2 and 12; SC-016, SC-017)
- [X] T056 [P] [US2] Unit tests for the sync engine in `apps/mobile/tests/unit/sync-engine.test.ts`: an offline save stays pending and shows at once, the push is idempotent and retried, deleting an unsent entry removes it without ever sending it, pull with a cursor applies tombstones, and a pending count is available for the sign-out warning (scenario 15; SC-022; data-model.md `local_entry.sync_state`, `local_entry.server_seq`, `local_entry.deleted_at`)
- [X] T057 [P] [US2] Integration tests for the maintenance jobs in `apps/api/tests/integration/jobs.test.ts`: tombstones older than 30 days are removed and newer ones stay, the runner starts and stops with the server, and a failing job does not stop the others (data-model.md `poop_entry.deleted_at`)
- [X] T058 [P] [US2] Component tests for the drawer in `apps/mobile/tests/component/log-entry-drawer.test.ts`: full-screen drawer with a close control and a full-width Save entry button (scenario 1), toilet row shows icon, truncated text, and distance (scenario 3), Save disabled until a place is chosen (scenario 4), one selection that moves on tap (scenario 5), close without saving creates nothing (scenario 13), Save entry creates exactly one entry on repeated taps (FR-020)
- [X] T059 [P] [US2] Component tests for the Unpinned Location dialog in `apps/mobile/tests/component/unpinned-dialog.test.ts`: Add and No Thanks shown after saving Unpinned Location (scenario 8), Add requests the add flow (scenario 9), No Thanks closes and stays on the Dashboard (scenario 10), signed out gets the sign-in prompt (scenario 11), at the suggestion limit the flow does not start (scenario 16), the saved entry stays Unpinned Location (scenario 14; data-model.md `poop_entry.place_kind`)
- [X] T060 [P] [US2] End-to-end test in `apps/mobile/tests/e2e/log-entry.spec.ts`: signed-out and signed-in journeys covering scenarios 1 to 6, 8, and 10 to 15 in full, plus the parts of scenarios 7, 9, and 16 that exist before the Map tab does: a pinned entry is saved linked to its toilet (checked through `PUT /v1/entries/{id}`), Add sets the add-flow request and opens the Map tab, and at the limit Add does not set it. The remaining UI parts of those scenarios are asserted in the US4 and US5 end-to-end tests. Includes signed-in saving with `context.setOffline(true)` then back online (scenario 15)
- [X] T061 [P] [US2] End-to-end test in `apps/mobile/tests/e2e/tracker-log-flow.spec.ts` for User Story 1 scenario 1: Log new entry, choose a place, Save entry, then the history and count update within 1 second (SC-001)

### Implementation for User Story 2

- [X] T062 [US2] Implement `apps/api/src/services/locations.ts` (nearest approved locations with a PostGIS distance order) and `apps/api/src/routes/locations.ts` with `GET /v1/locations/nearby` (depends on T053, T025)
- [X] T063 [US2] Implement `apps/api/src/services/entries.ts` and `apps/api/src/routes/entries.ts` with `PUT` and `DELETE /v1/entries/{id}` and `GET /v1/entries/changes`, assigning `poop_entry.change_seq` from a global sequence and publishing `entries.changed` through the realtime service (depends on T054, T028)
- [X] T064 [US2] Implement `apps/api/src/jobs/index.ts` (an in-process interval runner started from `apps/api/src/server.ts`) and `apps/api/src/jobs/purge-tombstones.ts` removing `poop_entry` rows whose `poop_entry.deleted_at` is older than 30 days (data-model.md `poop_entry.deleted_at`) (depends on T057, T063)
- [X] T065 [US2] Seed approved toilet locations around a test area in `apps/api/seed/locations.ts` (data-model.md `toilet_location.status`, `toilet_location.address_text`, `toilet_location.geom`) and call it from `apps/api/seed/seed.ts`
- [X] T066 [P] [US2] Implement `apps/mobile/src/features/logging/place-list.ts` (depends on T055)
- [X] T067 [US2] Implement `apps/mobile/src/lib/sync/sync-engine.ts` (outbox push, cursor pull, triggers on reconnect, launch, and `entries.changed`) and `apps/mobile/src/lib/sync/index.ts` wired to the session store (depends on T056, T038, T049, T063)
- [X] T068 [US2] Implement `apps/mobile/src/features/logging/LogEntryDrawer.vue` (full-screen Drawer, rows, selection, full-width Save entry, close control) using `place-list.ts`, the geolocation wrapper, and the nearby API (depends on T058, T066, T062)
- [X] T069 [US2] Implement `apps/mobile/src/features/logging/UnpinnedDialog.vue` and `apps/mobile/src/stores/add-flow-request.ts` (an intent flag the Map tab reads in User Story 5) (depends on T059)
- [X] T070 [US2] Wire the Log new entry button into `apps/mobile/src/features/dashboard/TrackerDashboard.vue`: open the drawer, save through the entry repository with `local_entry.location_label` copied at save time, trigger the sync engine, show the Unpinned Location dialog (depends on T068, T069, T052, T067)

**Checkpoint**: Stories 1 and 2 together are the MVP: log with a place, signed out or in, online or off.

---

## Phase 5: User Story 3 - See my pattern on a calendar and a chart (Priority: P2)

**Goal**: A calendar with icon and badge per day, and a line chart with weekly, monthly, and yearly views, both matching the history exactly.

**Independent Test**: Seed entries across days (one day with three), check the calendar marks and badge, switch the chart views, and compare points with the seeded data.

### Tests for User Story 3 (write first, confirm they fail)

- [X] T071 [P] [US3] Unit tests for calendar aggregation in `apps/mobile/tests/unit/aggregates-calendar.test.ts`: one entry gives an icon, three give a badge of 3, an empty day gives nothing, grouping uses the device's local day (scenarios 1 to 3, SC-010)
- [X] T072 [P] [US3] Unit tests for chart series in `apps/mobile/tests/unit/aggregates-chart.test.ts`: one point per day for weekly, monthly, and yearly views, zero filled for empty periods, and only these three views exist (scenarios 5 to 7, SC-010)
- [X] T073 [P] [US3] Component tests for `CalendarCard` in `apps/mobile/tests/component/calendar-card.test.ts`: icon and badge rendering, moving to another month shows that month's marks (scenario 4)
- [X] T074 [P] [US3] Component tests for `ChartCard` in `apps/mobile/tests/component/chart-card.test.ts`: view toggle, day on the horizontal axis and count on the vertical axis, flat line at zero (scenarios 5 to 7)
- [X] T075 [P] [US3] End-to-end test in `apps/mobile/tests/e2e/calendar-chart.spec.ts` checking that calendar, chart, and history agree for the same seeded period (scenarios 1 to 7, SC-010)

### Implementation for User Story 3

- [X] T076 [US3] Implement `apps/mobile/src/features/dashboard/aggregates.ts` (calendar day counts, chart series) (depends on T071, T072, T049)
- [X] T077 [P] [US3] Implement `apps/mobile/src/features/dashboard/CalendarCard.vue` using the shadcn-vue Calendar with a custom day cell (poop icon and badge) (depends on T073, T076)
- [X] T078 [P] [US3] Implement `apps/mobile/src/features/dashboard/ChartCard.vue` using the shadcn-vue Chart (Unovis line chart) with the weekly, monthly, and yearly toggle (depends on T074, T076)
- [X] T079 [US3] Add the calendar and chart cards below the history in `apps/mobile/src/features/dashboard/TrackerDashboard.vue` (depends on T077, T078)

**Checkpoint**: Stories 1 to 3 work independently of the map.

---

## Phase 6: User Story 4 - Find toilets on the map (Priority: P2)

**Goal**: A full-screen map of approved toilets with clustering, search, and a details drawer with the grayed or active "entered here" icon.

**Independent Test**: With seeded approved, pending, and disapproved locations, open the Map tab, zoom, tap a toilet, read its details, search, and log an entry at a toilet to see its icon turn active.

### Tests for User Story 4 (write first, confirm they fail)

- [X] T080 [P] [US4] Integration tests for `GET /v1/locations?bbox=` in `apps/api/tests/integration/locations-bbox.test.ts`: approved only, inside the box only, at most 5,000 items, 422 on a malformed `bbox` (scenarios 1, 10, and 11; FR-031)
- [X] T081 [P] [US4] Integration tests for `GET /v1/locations/{id}` in `apps/api/tests/integration/location-details.test.ts`: approved is public, pending or disapproved is visible only to the submitter and admins and 404 otherwise, `enteredHereCount` counts different users with a non-deleted linked entry, `viewerHasEntered`, at most 5 photos each with a presigned GET URL that returns the image, and `viewerHasEntered` set from the caller's entries when a token is sent (scenarios 3, 4, and 11; data-model.md `poop_entry.location_id`, `poop_entry.deleted_at`, `toilet_location.status`)
- [X] T082 [P] [US4] Integration tests for `GET /v1/geocode` in `apps/api/tests/integration/geocode.test.ts` with a fake provider: places plus saved locations by trigram match, cached repeats, one call per second to the provider, 503 `search_unavailable` on failure (scenario 9)
- [X] T083 [P] [US4] Unit tests for the local "has entered" derivation in `apps/mobile/tests/unit/entered-here.test.ts`: active when the viewer has at least one non-deleted linked entry (signed-in or on the device), grayed otherwise, always grayed for an admin, the count drop after deleting the last entry, and the precedence rule: the icon is active when the server's `viewerHasEntered` or a local non-deleted linked entry says so, while N always comes from the server and ignores entries still waiting to be sent (scenarios 5 to 8; FR-035)
- [X] T084 [P] [US4] Component tests for `MapView` and the details drawer in `apps/mobile/tests/component/map-view.test.ts`: pill search bar with the icon at its right inside, toilet icons for approved only, cluster with a count badge, half-screen details drawer with bidet, floor, nearby, other details, and photos, the "N have entered here" icon is not a button, empty-area message, no-network and permission-denied states (scenarios 1 to 4, 10, and 11)
- [X] T085 [P] [US4] End-to-end test in `apps/mobile/tests/e2e/map-browse.spec.ts` covering scenarios 1 to 11: zoom clusters and splits, tap opens details, log an entry at a toilet then the icon turns active and N rises (this also covers US2 scenario 7), search moves the map

### Implementation for User Story 4

- [X] T086 [US4] Add `GET /v1/locations` (bbox) to `apps/api/src/routes/locations.ts` and `apps/api/src/services/locations.ts` (depends on T080, T062)
- [X] T087 [US4] Implement `GET /v1/locations/{id}` in `apps/api/src/routes/locations.ts` and `apps/api/src/services/locations.ts` with visibility rules, the entered-here count, `viewerHasEntered` (using `optionalUser`), and presigned GET photo URLs valid for 1 hour (depends on T081, T086)
- [X] T088 [US4] Implement `apps/api/src/services/geocoder.ts` (provider interface, Nominatim adapter, cache, one call per second queue, descriptive `User-Agent`) and `apps/api/src/routes/geocode.ts`, using the trigram index on `toilet_location.address_text` (depends on T082, T086)
- [X] T089 [P] [US4] Implement `apps/mobile/src/lib/local-db/entered-here.ts` applying the precedence rule from T083 (depends on T083, T049)
- [X] T090 [US4] Implement `apps/mobile/src/features/map/MapView.vue` with the mapcn-vue `Map`, `MapControls`, and `MapClusterLayer` (toilet icon and count badge, falling back to a plain MapLibre symbol layer if the cluster layer cannot show the badge), device-location centering, and the empty, offline, and permission-denied states (depends on T084, T086, T036)
- [X] T091 [P] [US4] Implement `apps/mobile/src/features/map/SearchBar.vue` (floating pill, full width, search icon at its right inside, submit calls the geocode API and moves the map) (depends on T088)
- [X] T092 [US4] Implement `apps/mobile/src/features/map/LocationDetailsDrawer.vue` (half-screen drawer) and `EnteredHereIcon.vue` (display only, active or grayed) (depends on T087, T089)
- [X] T093 [US4] Add map data composables in `apps/mobile/src/features/map/use-map-locations.ts` (bbox query with TanStack Query, `location.approved` events add points to the map) (depends on T090, T038)

**Checkpoint**: The map works with approved locations from the seed.

---

## Phase 7: User Story 5 - Suggest a toilet location (Priority: P3)

**Goal**: Signed-in users add a pin, fill the form, and submit a pending suggestion, with a limit of 5 pending, a grayed button and tooltip at the limit, and photos.

**Independent Test**: As a regular user, suggest locations until the button gray-outs, check the tooltip, then have an admin decide one and see the button return. As an admin, a suggestion is approved at once.

### Tests for User Story 5 (write first, confirm they fail)

- [X] T094 [P] [US5] Integration tests for `POST /v1/locations` in `apps/api/tests/integration/suggest.test.ts`: a regular user's suggestion is `pending`, an admin's is `approved` with decider fields, the sixth pending returns 409 `suggestion_limit_reached`, 20 parallel requests from one user give exactly 5 successes, the limit is per user, validation of floor, nearby, other details, and photo count, address text falls back to the coordinates (scenarios 5, 6, 11, 12, 15; SC-021; data-model.md `toilet_location.floor_number`, `toilet_location.nearby`, `toilet_location.other_details`, `toilet_location.address_text`, `toilet_location.status`, `toilet_location.decided_by`, `toilet_location.decided_at`)
- [X] T095 [P] [US5] Integration tests for `POST /v1/uploads/photos` and photo attachment in `apps/api/tests/integration/uploads.test.ts` against the dev storage: content type and size validation, a real PUT to the presigned URL succeeds with `requestChecksumCalculation: "WHEN_REQUIRED"`, an oversize upload is refused through the signed `ContentLength`, attaching more than 5 photos fails, and unattached uploads are removed by the cleanup job after 24 hours (scenario 8; data-model.md `photo.content_type`, `photo.size_bytes`, `photo.position`, `photo.location_id`, `photo.storage_key`)
- [X] T096 [P] [US5] Integration tests in `apps/api/tests/integration/suggest-events.test.ts` for `location.submitted`, `quota.changed`, and (for admins) `location.approved`, delivered to the right recipients per `contracts/realtime-events.md` (scenario 14)
- [X] T097 [P] [US5] Unit tests for the add-flow state machine in `apps/mobile/tests/unit/add-flow.test.ts`: idle, pinning, pinned, form, submitting, cancel from any state, tapping elsewhere moves the pin, and the Unpinned Location request starts it (scenarios 1 to 3, 9)
- [X] T098 [P] [US5] Component tests for `AddLocationButton` in `apps/mobile/tests/component/add-button.test.ts`: icon sequence toilet-plus, X, checkmark, grayed at 5 pending with a tooltip that closes on tap elsewhere and never starts the flow, normal again when `quota.changed` arrives, never grayed for admins (scenarios 1, 12, 13, 14, 15)
- [X] T099 [P] [US5] Component tests for `AddLocationForm` in `apps/mobile/tests/component/add-form.test.ts`: fields and full-width Add Location button, only the pin required, photo previews and removal, a failed submit keeps the drawer open with input intact (scenarios 4, 5, 8, 10)
- [X] T100 [P] [US5] Component tests for the success path in `apps/mobile/tests/component/add-success.test.ts`: toast from the top, search bar, list button, add button, and tab bar return, the toilet is not on the map and shows Pending in the list (scenarios 6 and 7)
- [X] T101 [P] [US5] End-to-end test in `apps/mobile/tests/e2e/suggest.spec.ts` covering scenarios 1 to 15, including the sign-in prompt when signed out (scenario 9), and the UI parts of US2 scenarios 9 and 16 (Add in the Unpinned Location dialog starts the add flow, and at the limit the grayed button shows its tooltip instead)

### Implementation for User Story 5

- [X] T102 [US5] Implement `apps/api/src/services/suggestions.ts` (per-user advisory lock, count pending, insert, reverse-geocode text with coordinate fallback, attach photos, admin auto-approval) and `POST /v1/locations` in `apps/api/src/routes/locations.ts` (depends on T094, T088)
- [X] T103 [US5] Implement `apps/api/src/services/storage.ts` (S3 client with `requestChecksumCalculation: "WHEN_REQUIRED"`, presign with the exact `ContentLength` and `S3_PUBLIC_ENDPOINT`, object checks, presigned GET URLs), `apps/api/src/routes/uploads.ts`, and `apps/api/src/jobs/cleanup-photos.ts` registered with the jobs runner (depends on T095, T102, T064, T012)
- [X] T104 [US5] Publish `location.submitted`, `quota.changed`, and `location.approved` from the suggestion service through `apps/api/src/services/realtime.ts`, and keep the `/v1/me` quota correct (depends on T096, T102)
- [X] T105 [US5] Seed several pending suggestions and one user with 5 pending in `apps/api/seed/locations.ts` (FR-078; data-model.md `toilet_location.status`, `toilet_location.submitted_by`)
- [X] T106 [US5] Implement `apps/mobile/src/features/map/add-flow.ts` (the state machine, reading the intent flag from `add-flow-request.ts`) (depends on T097, T069)
- [X] T107 [US5] Implement `apps/mobile/src/features/map/AddLocationButton.vue` (icon changes, grayed state, tooltip, `motion-v`) (depends on T098, T106)
- [X] T108 [US5] Implement the floating-UI hiding in `apps/mobile/src/features/map/MapView.vue` and `apps/mobile/src/App.vue`: search bar, list button, and tab bar slide out during the add flow and return on cancel or success (FR-004, FR-040) (depends on T106, T040)
- [X] T109 [US5] Implement `apps/mobile/src/features/map/PinPicker.vue` (tap to place, tap elsewhere to move, centered prompt text) (depends on T106, T090)
- [X] T110 [US5] Implement `apps/mobile/src/lib/photos.ts` (resize to at most 1600 px on the long side, presign, upload with progress, retries) (depends on T103)
- [X] T111 [US5] Implement `apps/mobile/src/features/map/PhotoPicker.vue` (choose up to 5 photos, previews, remove, size and type messages) (depends on T099, T110)
- [X] T112 [US5] Implement `apps/mobile/src/features/map/AddLocationForm.vue` (full-screen drawer: has-bidet checkbox, floor number, nearby, other details, photo picker from `PhotoPicker.vue`, full-width Add Location, validation from the shared schemas) (depends on T099, T111, T019)
- [X] T113 [US5] Wire submit, the top toast with Sonner, UI restoration, error handling, and quota refresh from `/v1/me` and `quota.changed`, plus the sign-in prompt for signed-out users (depends on T100, T107, T112, T104)

**Checkpoint**: Suggestions work end to end except for admin decisions.

---

## Phase 8: User Story 6 - Browse locations and follow my suggestions (Priority: P3)

**Goal**: A full-screen list drawer with statuses, a details view with a back button, and live status updates.

**Independent Test**: With approved, pending, and disapproved locations, open the list as the submitter and as another user, check what each sees, open a row, go back, and see a status change arrive live.

### Tests for User Story 6 (write first, confirm they fail)

- [X] T114 [P] [US6] Integration tests for `GET /v1/locations/list` in `apps/api/tests/integration/locations-list.test.ts`: signed out sees approved, a regular user sees approved plus their own in any status, an admin sees all with pending first, cursor paging (scenarios 2 and 9; FR-049)
- [X] T115 [P] [US6] Component tests for `LocationsListDrawer` in `apps/mobile/tests/component/locations-list.test.ts`: opens full-screen from the circular button left of the search bar, rows show icon, text, and a status label, long text is truncated with an ellipsis and does not push the label out, empty message (scenarios 1, 3, 4, and 8)
- [X] T116 [P] [US6] Component tests for the details view in `apps/mobile/tests/component/list-details.test.ts`: a row opens details (small map with the pin, bidet, floor, nearby, other details, photos, status) and Back returns to the list at the same scroll position (scenarios 5 and 6)
- [X] T117 [P] [US6] End-to-end test in `apps/mobile/tests/e2e/locations-list.spec.ts` covering scenarios 1 to 9, including a status change made through the API reaching the open list within 2 seconds (scenario 7)

### Implementation for User Story 6

- [X] T118 [US6] Implement the list service and `GET /v1/locations/list` in `apps/api/src/services/locations.ts` and `apps/api/src/routes/locations.ts`, using `optionalUser` so signed-out, regular, and admin callers each get their own list (depends on T114, T087)
- [X] T119 [US6] Implement `apps/mobile/src/features/map/LocationsListDrawer.vue` and the circular list button in `MapView.vue` (depends on T115, T118, T090)
- [X] T120 [US6] Implement the in-drawer details view with the small map and the Back button in `apps/mobile/src/features/map/ListDetailsView.vue` (depends on T116, T119)
- [X] T121 [US6] Invalidate and refresh the open list on `location.submitted`, `location.decided`, and `location.approved` events in `apps/mobile/src/lib/query.ts` (FR-052) (depends on T119, T038)

**Checkpoint**: Users can follow their suggestions.

---

## Phase 9: User Story 7 - Admin approves or disapproves suggestions (Priority: P3)

**Goal**: Admins see check and X buttons on pending rows. A confirmation dialog with a 10 second countdown applies a decision only if confirmed in time.

**Independent Test**: With several pending suggestions, as an admin confirm, cancel, and let the countdown run out for each action, and check the status, the map, and the counts. With two admins, the second sees "already decided".

### Tests for User Story 7 (write first, confirm they fail)

- [X] T122 [P] [US7] Integration tests for `POST /v1/locations/{id}/decision` in `apps/api/tests/integration/decision.test.ts`: admin only (403 otherwise, 401 signed out), approve and disapprove set `toilet_location.status`, `toilet_location.decided_by`, and `toilet_location.decided_at`, only a pending row changes, two concurrent decisions give exactly one success and one 409 `already_decided`, and events `location.decided`, `location.approved`, and `quota.changed` are delivered (scenarios 9, 10, 11)
- [X] T123 [P] [US7] Integration tests in `apps/api/tests/integration/role-guard.test.ts` that every admin route (`decision` and the analytics routes) rejects regular and signed-out callers (SC-018, FR-029)
- [X] T124 [P] [US7] Component tests for `ReviewDialog` in `apps/mobile/tests/component/review-dialog.test.ts` with a fake clock: names the location and the action, shows Proceed, Cancel, and a progress bar from 10 seconds, Proceed applies, Cancel changes nothing, reaching zero closes the dialog and cancels, only one dialog at a time, signing out closes it, backgrounding does not stop the countdown (scenarios 4 to 8; FR-054 to FR-058; SC-013)
- [X] T125 [P] [US7] Component tests for the admin list rows in `apps/mobile/tests/component/admin-rows.test.ts`: pending rows have check and X, decided rows have only a status label, regular and signed-out users never see the buttons (scenarios 1 to 3)
- [X] T126 [P] [US7] End-to-end test in `apps/mobile/tests/e2e/admin-review.spec.ts` with two browser contexts covering scenarios 1 to 11: confirm, cancel, and timeout paths, the submitter's list and the map update within 2 seconds, and the second admin sees "already decided" (SC-007, SC-012)

### Implementation for User Story 7

- [X] T127 [US7] Implement `apps/api/src/services/decisions.ts` (one conditional update on `toilet_location.status = 'pending'`, set decider fields, publish events) and `POST /v1/locations/{id}/decision` behind `requireAdmin` (depends on T122, T123, T022, T104)
- [X] T128 [US7] Implement `apps/mobile/src/features/map/ReviewDialog.vue` (Alert Dialog, Progress countdown from an injectable clock, one open at a time) (depends on T124)
- [X] T129 [US7] Add the check and X buttons to admin rows in `LocationsListDrawer.vue`, call the decision API, show the "already decided" and offline messages (depends on T125, T128, T127, T119)
- [X] T130 [US7] Seed admin review data (pending suggestions from two different users) in `apps/api/seed/locations.ts` for quickstart story 7 (depends on T105)

**Checkpoint**: Suggestions can be approved or disapproved.

---

## Phase 10: User Story 8 - Admin sees how the app is used (Priority: P3)

**Goal**: The admin Dashboard shows four counts, a registered-users line chart, and an active-users bar chart.

**Independent Test**: Seed accounts, activity, and locations with known dates, sign in as an admin, and compare every figure with the seeds.

### Tests for User Story 8 (write first, confirm they fail)

- [X] T131 [P] [US8] Integration tests for `POST /v1/activity` in `apps/api/tests/integration/activity.test.ts`: one row per user per UTC day, repeats change nothing, pings in the future or older than 7 days are rejected, offline pings with their original time count for that day (data-model.md `activity_record.user_id`, `activity_record.day`; FR-066)
- [X] T132 [P] [US8] Integration tests for the analytics routes in `apps/api/tests/integration/analytics.test.ts`: summary counts match seeded data, the registered-users running total and active-users series for day (30 days), month (12 months), and year, UTC boundaries, zero periods, admin only, only counts are returned, a deleted account no longer counts (scenarios 3 to 7, 10; SC-014)
- [X] T133 [P] [US8] Unit tests for activity pings in `apps/mobile/tests/unit/activity.test.ts`: a ping on open, on return from the background, and on sign-in, queued in `activity_outbox` when offline and sent later (data-model.md `activity_outbox.day`, `activity_outbox.sent`)
- [X] T134 [P] [US8] Component tests for `AdminDashboard` in `apps/mobile/tests/component/admin-dashboard.test.ts`: four counts, the line chart, the bar chart with day, month, and year views, zero-value empty states, no tracker views, a regular user never gets it (scenarios 1, 2, 5, 6, 7, 9, 11)
- [X] T135 [P] [US8] End-to-end test in `apps/mobile/tests/e2e/admin-dashboard.spec.ts` covering scenarios 1 to 11, including that a new suggestion moves "current suggested locations" within a minute and that only counts are shown (SC-014, SC-015)

### Implementation for User Story 8

- [X] T136 [US8] Implement `apps/api/src/routes/activity.ts` and `apps/api/src/services/activity.ts` (depends on T131)
- [X] T137 [US8] Implement `apps/api/src/services/analytics.ts` (SQL over generated periods, in-memory cache of 2 seconds for the four counts (so a refresh triggered by a suggestion event is never stale) and 30 seconds for the series, so the figures stay well under the 1 minute of FR-068) and `apps/api/src/routes/analytics.ts` for `/v1/admin/analytics/summary`, `/registered-users`, and `/active-users` behind `requireAdmin` (depends on T132, T136)
- [X] T138 [US8] Implement `apps/mobile/src/lib/activity.ts` (visibility and app-focus triggers, outbox, resend) (depends on T133, T033)
- [X] T139 [US8] Implement `apps/mobile/src/features/dashboard/AdminDashboard.vue`, `StatCard.vue`, `RegisteredUsersChart.vue`, and `ActiveUsersChart.vue`, refetching every 30 seconds and on pending-count events, and route admins to it in `DashboardView.vue` (depends on T134, T137, T052)
- [X] T140 [US8] Seed analytics demo data (accounts with spread-out creation dates and activity records) in `apps/api/seed/analytics.ts` for development and the end-to-end test (data-model.md `activity_record.day`)

**Checkpoint**: Admins can see usage.

---

## Phase 11: User Story 9 - Settings, account, and appearance (Priority: P3)

**Goal**: Settings list, dark mode, account settings, delete account, forgot password, and the sign-in carry-over and sign-out behavior.

**Independent Test**: Flip dark mode and restart, sign up with local entries, sign out, request and complete a password reset, and delete an account, as a regular user and as an admin.

### Tests for User Story 9 (write first, confirm they fail)

- [X] T141 [P] [US9] Integration tests for account deletion effects in `apps/api/tests/integration/account-deletion.test.ts`: entries and activity cascade, suggested locations stay with `toilet_location.submitted_by` null, entered-here numbers drop, sessions are revoked, the password is required, admins are refused with 403 (scenarios 11 to 14; FR-075; SC-019)
- [X] T142 [P] [US9] Component tests for the Settings view in `apps/mobile/tests/component/settings-view.test.ts`: signed-in list shows Account settings, dark mode switch, and a full-width Logout, signed-out shows Sign in and Sign up instead of Logout, dark mode switch applies immediately and persists in `app_setting` (scenarios 3, 4, 5)
- [X] T143 [P] [US9] Unit tests for the session lifecycle in `apps/mobile/tests/unit/session-lifecycle.test.ts`: on sign-in every `local_entry.owner_id` null becomes the user and `pending`, pushed once with none lost or duplicated, a second sign-in adds nothing twice, sign-out warns with the pending count, then removes the user's rows and keeps unowned rows (scenarios 6 and 7; SC-004; FR-026; FR-076)
- [X] T144 [P] [US9] Component tests for `AccountSettings` in `apps/mobile/tests/component/account-settings.test.ts`: change display name and password, Delete account with a confirmation and cancel, offline message, no Delete action for an admin (scenarios 8, 11, 12, 13)
- [X] T145 [P] [US9] Component tests for the Forgot password screens in `apps/mobile/tests/component/forgot-password.test.ts`: the same message whether or not an account exists, used and expired link messages (scenarios 15 to 17)
- [X] T146 [P] [US9] End-to-end test in `apps/mobile/tests/e2e/settings-account.spec.ts` covering scenarios 3 to 17 with Mailpit: reset email, API-hosted reset page, new password works, old one fails, link reuse is rejected, account deletion, and signup after deletion with the same email (scenario 14)

### Implementation for User Story 9

- [X] T147 [US9] Implement `apps/mobile/src/features/settings/SettingsView.vue` (list, dark mode switch, full-width Logout or Sign in and Sign up row) (depends on T142, T042)
- [X] T148 [US9] Implement dark mode persistence in `apps/mobile/src/lib/theme.ts` using `app_setting`, applied to the shadcn-vue theme tokens (FR-071) (depends on T142, T043)
- [X] T149 [US9] Implement `apps/mobile/src/features/settings/AccountSettings.vue` (display name, password change, Delete account dialog with password, hidden for admins) (depends on T144, T141)
- [X] T150 [US9] Implement `apps/mobile/src/features/auth/ForgotPasswordView.vue` and the link from the sign-in form (the reset link opens the API-hosted page from T031) (depends on T145, T031)
- [X] T151 [US9] Implement `apps/mobile/src/lib/sync/session-lifecycle.ts` (carry-over on sign-in, sign-out purge and warning dialog) and wire it into the session store (depends on T143, T067)

**Checkpoint**: All user stories are complete.

---

## Phase 12: Polish & Cross-Cutting Concerns

- [X] T152 [P] Add Playwright checks for layout at 360 px wide with no sideways scroll on every screen, and a tablet-width (768 px) check that every screen stays usable in `apps/mobile/tests/e2e/layout.spec.ts` (SC-009, FR-001)
- [X] T153 [P] Add performance checks: the map with 5,000 locations keeps at least 30 frames per second while panning and zooming and shows markers within 1 second of becoming visible (SC-008) in `apps/mobile/tests/e2e/perf-map.spec.ts`, logging shows in under 1 second (SC-001), and the admin Dashboard loads in under 3 seconds (SC-015) in `apps/api/tests/integration/perf.test.ts`
- [X] T154 [P] Accessibility pass: 44 px touch targets, labels on icon buttons, focus handling in drawers and dialogs, reduced-motion behavior test in `apps/mobile/tests/component/a11y.test.ts`
- [X] T155 Security review: confirm each admin route has a role test, rate limits on auth routes are on, CORS is restricted, Tauri capabilities are least-privilege, and no secrets are committed; record findings in `specs/001-poop-tracker-toilet-finder/research.md` section 9
- [X] T156 Verify native builds on an Android device or emulator (SQL plugin, geolocation, store, photo picker, deep behavior of the tab bar and drawers) and list any iOS follow-up that needs macOS in `README.md`
- [X] T157 Update `specs/001-poop-tracker-toilet-finder/research.md` (final dependency list and any decision that changed during implementation) and `README.md` so they match what was built
- [X] T158 [P] Add timed end-to-end checks in `apps/mobile/tests/e2e/timing.spec.ts`: nearby toilet details open within 10 seconds of opening the Map tab (SC-005), a suggestion is submitted in under 2 minutes (SC-006), and a forgotten password is reset in under 3 minutes not counting email delivery (SC-020)
- [X] T159 Record the launch decisions listed in research.md section 9 (production map tiles and their license, production geocoder, hosting, email provider, CI provider, session token storage) in `specs/001-poop-tracker-toilet-finder/launch-decisions.md`, each with an owner and a decision date
- [X] T160 Run the whole `quickstart.md` validation end to end against a fresh `pnpm env:reset`, fix any gaps, and tick each scenario
- [X] T161 Check the scenario coverage table in `specs/001-poop-tracker-toilet-finder/tasks.md` against the test files under `apps/api/tests` and `apps/mobile/tests`, and confirm every acceptance scenario has a passing test (Principle III)
- [X] T162 Simplify the map screen and fix where toasts appear: remove the zoom buttons, the locate button, and the on-map credit label from `apps/mobile/src/features/map/ToiletMap.vue`, and make toasts appear at the top by default in `apps/mobile/src/components/ui/sonner/Sonner.vue`. The map data credit is still owed to its sources, so this leaves a pre-launch item in research.md section 9
- [X] T163 Show the map data credit in an About section on the Settings screen: `apps/mobile/src/features/settings/AboutSection.vue` and `apps/mobile/tests/component/about-section.test.ts`, with the wording and links the map style declares (research.md section 9)
- [X] T164 Load the toast stylesheet so toasts really appear at the top: import `vue-sonner/style.css` in `apps/mobile/src/styles/main.css`, with a test that checks the toaster is positioned at the top of the screen and not only labelled top (`apps/mobile/tests/e2e/toast-position.spec.ts`)
- [X] T165 Make `pnpm install --frozen-lockfile` pass in CI: list the two dependencies whose build scripts pnpm 12 reports as ignored (`@prisma/client` and `better-sqlite3`, both optional extras of Better Auth that this project does not use) as not allowed in `allowBuilds` in `pnpm-workspace.yaml`, so the install no longer stops on them, and make the browser tests wait for the map to be ready and retry once in CI
- [X] T166 Cut the first release: a `release/task-166` branch from `staging` that carries all nine user stories, opened as a pull request to `main`, with the pull request merged by the maintainer (squash and merge) and the result merged back into `staging`
- [X] T167 Stop two tests failing by timing on a slow CI runner: give the account deletion test in `apps/mobile/tests/component/account-settings.test.ts` up to 10 seconds to reach the Dashboard, since the first visit loads the whole screen
- [X] T168 Add a `/release-pr` skill in `.claude/skills/release-pr/SKILL.md` that writes the release PR title and description, computes the version from tags, and cuts or fast-forwards the release branch from `staging`, so each release is prepared the same way
- [X] T169 Stop a chart timer from failing the unit test run after the test environment is gone: unmount every component after each test in `apps/mobile/tests/setup.ts`
- [X] T170 Make `.github/workflows/ci.yml` follow the usual GitHub Actions setup: run on every pull request and on pushes to `main` only (no second run after each squash merge into `staging`), allow manual runs, give the workflow read-only repository access, cancel superseded runs on pull requests but never on `main`, and set a time limit on each job
- [X] T171 Merge `main` back into `staging` after v1.0.0 with a merge commit on its own branch (`chore/task-171`), then fast-forward `staging` to it, so `main` is an ancestor of `staging` (constitution, Branching rule 4)
- [X] T172 Add the merge, tag, and merge-back steps to `.claude/skills/release-pr/SKILL.md`, including why the merge-back PR must not use `main` as its head
- [X] T173 Update the development environment requirements in `specs/001-poop-tracker-toilet-finder/spec.md` (Update 4): one `docker compose up` starts every service and the app in a browser, with first-start preparation, live reload, movable ports, and ordered start-up (FR-077 to FR-083, SC-011)
- [X] T174 Make one `docker compose up` start the whole development stack (FR-077 to FR-083, SC-011): add a one-shot `setup` service that creates the photo bucket, applies migrations, and seeds only an empty database (`apps/api/seed/first-start.ts`), a `web` service running the browser build with live reload (`docker/web.Dockerfile`), healthchecks and ordered start-up, a port variable for every published port, and `scripts/env.sh` reduced to plain Compose commands; test first in `apps/api/tests/unit/compose.test.ts` and `apps/api/tests/unit/first-start.test.ts`, then update `README.md`, `plan.md`, `research.md` section 5, and `quickstart.md` to match
- [X] T175 Add `CONSTITUTION.md` (the project constitution, with `.specify/memory/constitution.md` pointing to it) and `ARCHITECTURE.md` (how the app, the API, the shared package, and the development stack fit together) beside `README.md`
- [X] T176 Release v1.0.1, a patch: a `release/task-176` branch from `staging` carrying the one-command development stack (T174), its spec change (T173), `CONSTITUTION.md` and `ARCHITECTURE.md` (T175), and the release skill's merge and tag steps (T172), opened as a pull request to `main`; after the merge, tag `v1.0.1` and merge `main` back into `staging`
- [X] T177 Merge `main` back into `staging` after v1.0.1 with a merge commit on its own branch (`chore/task-177`), then fast-forward `staging` to it
- [X] T178 Change the release flow in `CONSTITUTION.md` (v1.6.0), `README.md`, and `.claude/skills/release-pr/SKILL.md`: a release branch `release/vX.Y.Z` is cut from `main` (the latest release) and takes the chosen `staging` commits as cherry-picks, `main` is no longer merged back into `staging`, task branches are deleted once they merge into `staging`, and release branches are kept
- [X] T179 Ask the geolocation plugin for a high-accuracy position in `apps/mobile/src/lib/geolocation.ts`, so a phone with GPS but no network location (and the Android emulator) still finds nearby toilets; found during the Android check (T017); test first in `apps/mobile/tests/unit/network-geolocation.test.ts`
- [X] T180 Keep the Map tab's list button and search bar below a phone's status bar: position them from `--safe-top` in `apps/mobile/src/features/map/ListButton.vue` and `SearchBar.vue` instead of padding the search bar; found during the Android check (T017), where the list button sat under the status bar and could not be tapped; test first in `apps/mobile/tests/e2e/layout.spec.ts`
- [X] T181 Make the back button (Android's, and the browser's) close an open drawer before it leaves the screen: `apps/mobile/src/lib/back-closes.ts` adds a history step when a drawer opens and removes it when the drawer closes another way, used by `apps/mobile/src/components/ui/drawer/Drawer.vue`; found during the Android check (T017); test first in `apps/mobile/tests/unit/back-closes.test.ts` and `apps/mobile/tests/e2e/locations-list.spec.ts`
- [X] T182 Turn on the Content Security Policy for the native window in `apps/mobile/src-tauri/tauri.conf.json`: the app's own scripts and files, the API, photo storage, and the map tiles only, closing the open item from the security review (research.md section 9); test first in `apps/mobile/tests/unit/csp.test.ts`, then check the app on the Android emulator with no policy violations
- [X] T183 Protect `main` and `staging` on GitHub (pull request only, the three CI checks passing, branch up to date, admins included, linear history, no force-push or deletion), and say so in `README.md` and `.claude/skills/release-pr/SKILL.md`
- [X] T184 Use openstreetmap-style (github.com/Beirun/openstreetmap-style) for the map: bundle its light and dark styles and icons in `apps/mobile/public/map/` and `apps/mobile/src/lib/map-style.ts` with the icons loaded from the app, take tiles and fonts from OpenFreeMap, swap CARTO for OpenFreeMap in the CSP and the About credit, and record decision 1 in `launch-decisions.md`; test first in `apps/mobile/tests/unit/map-style.test.ts`, `csp.test.ts`, `about-section.test.ts`, and `apps/mobile/tests/e2e/map-clean.spec.ts`
- [X] T185 Stop tracking the files every Tauri Android build writes (generated Kotlin, Gradle caches, `tauri.properties`, the copied `tauri.conf.json`, the native library link), which `git add -A` picked up on branches without the Android project's own `.gitignore`; list them in the root `.gitignore` too
- [X] T186 Make the geocoding provider's address and key settings (`GEOCODER_URL`, `GEOCODER_KEY`) in `apps/api/src/lib/config.ts` and `apps/api/src/services/geocoder.ts`, so production can use LocationIQ's free tier (launch-decisions.md decision 2), and refuse the public Nominatim service in production; test first in `apps/api/tests/unit/geocoder.test.ts` and `lib.test.ts`
- [X] T187 Keep the session token and the device database out of Android cloud backups and device transfers: `android:allowBackup="false"` and `data_extraction_rules.xml` excluding every domain, in `apps/mobile/src-tauri/gen/android/app/src/main/` (launch-decisions.md decision 6); test first in `apps/mobile/tests/unit/android-backup.test.ts`
- [X] T188 Let the mailer sign in to the SMTP server and send from a verified address: `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, and `MAIL_FROM` settings in `apps/api/src/lib/config.ts` and `apps/api/src/auth/mailer.ts`, as Resend requires (launch-decisions.md decision 4), and refuse the development mail server and sender in production; test first in `apps/api/tests/unit/mailer.test.ts` and `lib.test.ts`
- [X] T189 Update the spec for the map and Settings changes (Update 5): the map centers on a tapped toilet with no dimming and stays usable, drawers swap in sequence, no empty-area message, inverted add button, the map follows the app's dark mode switch, searches fit the place, round cluster badges, the locations button moves above the add button with a toilet-and-person icon, and Sign in and Sign up are stacked (FR-031 to FR-033b, FR-036, FR-039, FR-048, FR-070)
- [X] T194 Keep the map usable while a toilet is open (FR-033 to FR-033b): the details drawer is not modal and not dimmed (`overlay` prop on `apps/mobile/src/components/ui/drawer/DrawerContent.vue`) and ignores taps on the map, a tapped toilet glides to the middle of the map above the drawer, and tapping another toilet closes the open drawer before opening the new one (`apps/mobile/src/features/map/MapView.vue`, `LocationDetailsDrawer.vue`, `ToiletLayer.vue`); test first in `apps/mobile/tests/e2e/map-browse.spec.ts`
- [X] T197 Show banners at the top, closing by themselves after 5 seconds with a countdown bar (FR-004a, FR-004b): a shared `apps/mobile/src/components/TimedBanner.vue`, used for the Map tab's sign-in prompt and its can't-load-toilets message, which shows again on each new failure; test first in `apps/mobile/tests/component/timed-banner.test.ts`, `apps/mobile/tests/e2e/map-browse.spec.ts`, and `suggest.spec.ts`
- [X] T198 Update the spec for the Dashboard (Update 7): period buttons inside the card and only filtering the count, Log new entry below the card, a history of the 10 latest entries that is 5 rows tall and scrolls, a View More row opening a full-screen drawer of all entries grouped by day with a pinned date label that opens a jump to menu (Last week, Last month, First entry, and a month calendar), and a range calendar for Specific range (FR-005 to FR-009d, US1 scenarios 2, 3, 6, 8 to 13)
- [X] T199 Build the Dashboard changes (Update 7, FR-005 to FR-009d): the period buttons inside the summary card and filtering only its count, a range calendar for Specific range (`apps/mobile/src/components/ui/range-calendar/`), Log new entry below the card, a history of the 10 latest entries that is 5 rows tall and scrolls with a View More row, and a full-screen history drawer grouped by day with a pinned label that opens a jump to menu (`apps/mobile/src/features/dashboard/`); test first in `apps/mobile/tests/component/dashboard-tracker.test.ts` and `apps/mobile/tests/e2e/tracker.spec.ts`
- [X] T200 Update the spec for the card (Update 8): a period bar of joined segments across the top of the card (Today, Week, Month, Year, Range), Range opening a floating range calendar, and entrance and exit animations for that calendar and the history's jump to menu (FR-007, FR-008, FR-008a, FR-008b, FR-009d, US1 scenarios 2 and 3)
- [X] T201 Build the card changes (Update 8, FR-007 to FR-008b): a period bar of joined segments above the count (Today, Week, Month, Year, Range) with the full period named over the count, Range opening a floating range calendar below the bar that closes when a range is picked, and entrance and exit animations for that calendar and the history's jump to menu; test first in `apps/mobile/tests/component/dashboard-tracker.test.ts`, `apps/mobile/tests/e2e/tracker.spec.ts`, and `layout.spec.ts`
- [X] T202 Update the spec for the map and locations list (Update 9): one even search bar color in dark mode, upvotes and downvotes on pending suggestions for regular users with counts shown to admins, location details that slide in with a View in Map button, no X buttons on drawers, and a pinning step with a Back button, a prompt that fades on the first touch, and a Pin Location button (FR-004c, FR-030a, FR-040 to FR-043, FR-049 to FR-053, FR-075, US4 scenario 15, US5 scenarios 1 to 4, 16, 17, US6 scenarios 2 to 18, US7 scenario 1)
- [X] T203 Make the search bar one color, matching the round buttons in both themes (FR-030a), and take the X button off every drawer, which now closes with a swipe down by its handle, the back button, or Escape (FR-004c): `apps/mobile/src/features/map/SearchBar.vue`, `LocationsListDrawer.vue`, `AddLocationForm.vue`, `apps/mobile/src/features/logging/LogEntryDrawer.vue`, and `apps/mobile/src/features/dashboard/FullHistoryDrawer.vue`; test first in `apps/mobile/tests/e2e/map-clean.spec.ts`, `locations-list.spec.ts`, `tracker.spec.ts`, and the drawer component tests
- [X] T204 Add votes on pending suggestions (FR-049 to FR-053, FR-075): the `location_vote` table and migration (data-model.md location_vote.value, location_vote.user_id) in `apps/api/src/db/schema.ts`, `PUT /v1/locations/{id}/vote` in `apps/api/src/services/votes.ts` and `routes/locations.ts`, every pending suggestion in a regular user's list with its count, the viewer's vote, and whether it is theirs, `location.voted` and the decision and suggestion events for every signed-in stream (`contracts/openapi.yaml`, `contracts/realtime-events.md`), and the count with upvote and downvote buttons on each row in `apps/mobile/src/features/map/LocationsListDrawer.vue`, `use-list.ts`, and `votes.ts`; test first in `apps/api/tests/integration/votes.test.ts`, `apps/mobile/tests/unit/votes.test.ts`, `use-list.test.ts`, `locations-signal.test.ts`, `apps/mobile/tests/component/locations-list.test.ts`, `admin-rows.test.ts`, and `apps/mobile/tests/e2e/locations-list.spec.ts`
- [X] T205 Slide a location's details in from the right over the list and back out (FR-051), and add View in Map (FR-051a, FR-051b): a light overlay with the button on the small map in `apps/mobile/src/features/map/ListDetailsView.vue`, and in `MapView.vue` a viewing mode that puts the list drawer away with its state kept, glides to the pin (shown even when pending), hides the other controls, and comes back with a Back button, a swipe up from a bottom handle, or the device's back button (`nextPopstate` in `apps/mobile/src/lib/back-closes.ts`); test first in `apps/mobile/tests/component/list-details.test.ts` and `apps/mobile/tests/e2e/locations-list.spec.ts`
- [X] T206 Rework the pinning step (FR-040 to FR-043): the add button hides with the other controls, a Back button at the top left and the device's back button cancel, the "Tap the map to pin a location" prompt fades on the first touch of the map, and a Pin Location button slides up at the bottom center once there is a pin and opens the form, in `apps/mobile/src/features/map/add-flow.ts`, `AddLocationButton.vue`, `MapView.vue`, and `ToiletLayer.vue`; a back step under another one (the form over the pinning step) no longer closes when the upper one does, in `apps/mobile/src/lib/back-closes.ts`; test first in `apps/mobile/tests/unit/add-flow.test.ts`, `back-closes.test.ts`, `apps/mobile/tests/component/add-button.test.ts`, `add-hiding.test.ts`, and `apps/mobile/tests/e2e/suggest.spec.ts`
- [X] T207 Update the spec for Update 10: a full-width Pin Location button, the User Suggested Locations list with pending suggestions only and the submitter's own upvote, Suggestion History in Settings with a jump to menu, Account Settings in Profile and Security sections with Personal Info (names, gender, birthdate, and a 60-day lock) and Change Password, personal details and the policy agreement at sign-up, and the Privacy Policy and Terms and Conditions pages (FR-041, FR-045, FR-048 to FR-053, FR-052e to FR-052h, FR-056, FR-069, FR-072a, FR-072b, FR-074 to FR-074d, FR-076a, US5, US6, US7, US9, US10)
- [X] T208 Make Pin Location full width (FR-041) and turn the drawer into User Suggested Locations (FR-045, FR-048 to FR-053): only pending suggestions, for everyone, newest first, with no status label, decided ones leaving every list, a Sign in to vote note for signed-out visitors, and a new suggestion saved with its submitter's upvote, which they can change like any vote (`apps/api/src/services/locations.ts`, `suggestions.ts`, `votes.ts`, `apps/api/seed/locations.ts`, `apps/mobile/src/features/map/LocationsListDrawer.vue`, `MapView.vue`); test first in `apps/api/tests/integration/locations-list.test.ts`, `votes.test.ts`, `suggest.test.ts`, `apps/mobile/tests/component/locations-list.test.ts`, `admin-rows.test.ts`, and `apps/mobile/tests/e2e/locations-list.spec.ts`
- [X] T209 Add Suggestion History (FR-052e to FR-052h): `GET /v1/me/suggestions` in `apps/api/src/routes/locations.ts` and `contracts/openapi.yaml`, a Settings row for regular users, and `apps/mobile/src/features/settings/SuggestionHistoryView.vue` listing the user's suggestions by day with pills, the pinned day label and jump to menu shared with the full history drawer (`apps/mobile/src/components/DayList.vue`, `apps/mobile/src/lib/day-groups.ts`), details that slide in, and View in Map opening the Map tab and coming back to the same details; test first in `apps/api/tests/integration/my-suggestions.test.ts`, `apps/mobile/tests/component/suggestion-history.test.ts`, `settings-view.test.ts`, and `apps/mobile/tests/e2e/suggestion-history.spec.ts`
- [X] T210 Add the Privacy Policy and the Terms and Conditions (FR-069, FR-076a): drafts written from what the app does in `apps/mobile/src/features/settings/policies.ts`, shown by `PolicyView.vue` with its last-updated date and a draft note, bundled so they open offline, and two Settings rows below Dark mode for everyone; the back button returns to where the page was opened from (`previousPath` in `apps/mobile/src/router.ts`); test first in `apps/mobile/tests/component/policy-pages.test.ts`, `settings-view.test.ts`, and `apps/mobile/tests/e2e/policies.spec.ts`
- [X] T211 Add the personal details and the new account screens (FR-072a, FR-072b, FR-074 to FR-074d): first name, last name, gender, birthdate, their change times, and the policy agreement on the user (migration `0002_personal_details.sql`; data-model.md user.first_name, user.last_name, user.gender, user.birthdate, user.gender_changed_at, user.birthdate_changed_at, user.terms_accepted_at), checked at sign-up in `apps/api/src/auth/auth.ts`, shown by `/v1/me`, and changed through `PATCH /v1/me/profile` with the 60-day lock (`apps/api/src/services/profile.ts`); Account Settings in Profile and Security sections, `PersonalInfoView.vue` with `apps/mobile/src/components/GenderPicker.vue`, `ChangePasswordView.vue`, and the sign-up form with every detail and the agreement checkbox; test first in `apps/api/tests/integration/profile.test.ts`, `apps/mobile/tests/component/personal-info.test.ts`, `change-password.test.ts`, `account-settings.test.ts`, `auth-forms.test.ts`, and `apps/mobile/tests/e2e/settings-account.spec.ts`
- [X] T212 Update the spec for Update 11: grayed-out vote buttons for signed-out visitors with a "Sign in to vote" tooltip on tap in place of the sign-in note, and a history that is always as tall as 5 rows, with blank space below fewer entries and a centered empty message (FR-009a, FR-050, FR-052c, US1 scenarios 5 and 8, US6 scenario 9)
- [X] T213 Show signed-out visitors the vote buttons grayed out, with a "Sign in to vote" tooltip on tap that closes on a tap elsewhere, in place of the sign-in note (FR-050, FR-052c), in `apps/mobile/src/features/map/LocationsListDrawer.vue`; and keep the Dashboard history as tall as 5 rows whatever the number of entries, with the empty message centered (FR-009a), in `apps/mobile/src/features/dashboard/HistoryList.vue`; test first in `apps/mobile/tests/component/locations-list.test.ts`, `apps/mobile/tests/e2e/locations-list.spec.ts`, and `tracker.spec.ts`
- [X] T214 Show the "Sign in to vote" message with the shadcn-vue tooltip (`apps/mobile/src/components/ui/tooltip/`), anchored to the tapped arrow like the add button's limit tooltip, in `apps/mobile/src/features/map/LocationsListDrawer.vue` (FR-050); test first in `apps/mobile/tests/component/locations-list.test.ts` and `apps/mobile/tests/e2e/locations-list.spec.ts`
- [X] T215 Use the Poopal app icon from poopal-appicon.png: its corners made transparent and squared to 1024 px in `apps/mobile/src-tauri/icons/source.png`, every size built with `pnpm tauri icon` into `apps/mobile/src-tauri/icons/` and the Android launcher folders, an adaptive Android icon on the brand brown (#945A30) with the art inside the safe zone, and `apps/mobile/public/favicon.png` for the browser tab; and turn poopal-mascot.png into `apps/mobile/src/components/PoopalMascot.vue`, a traced SVG in seven flat brand colors with a label or a decorative mode; test first in `apps/mobile/tests/unit/app-icon.test.ts` and `apps/mobile/tests/component/poopal-mascot.test.ts`
- [X] T216 Draw an outline of the mascot for empty states, shrugging with a puzzled look and a question mark, in `apps/mobile/src/components/EmptyMascot.vue` (stroked in the current text color, decoration only), and show it above the message of every empty list: the Dashboard history (`apps/mobile/src/features/dashboard/HistoryList.vue`), User Suggested Locations (`apps/mobile/src/features/map/LocationsListDrawer.vue`), and Suggestion History (`apps/mobile/src/features/settings/SuggestionHistoryView.vue`) (FR-004d, Update 12); test first in `apps/mobile/tests/component/empty-mascot.test.ts`, `locations-list.test.ts`, `suggestion-history.test.ts`, `dashboard-tracker.test.ts`, and `apps/mobile/tests/e2e/tracker.spec.ts`
- [X] T217 Replace the hand-drawn empty-state mascot with poopal-empty-state.png traced to SVG (vtracer, black and white) in `apps/mobile/src/components/EmptyMascot.vue`: the mascot shrugging in tall grass with a question mark, its shapes filled with the current text color so it follows light and dark mode, with the brows and mouth redrawn for an unsure look (FR-004d, Update 13); test first in `apps/mobile/tests/component/empty-mascot.test.ts`
- [X] T218 Give the empty-state drawing a proper dark mode (FR-004d, Update 14): the mascot's silhouette, traced from the drawing with the gap between its feet left out, filled in the text color with the lines cut out through an SVG mask, and the lines outside the mascot drawn as lines, in `apps/mobile/src/components/EmptyMascot.vue`, switched with Tailwind's `dark:` variant; test first in `apps/mobile/tests/component/empty-mascot.test.ts`
- [X] T195 Start the stack with `make up` like the team's other project: a root `Makefile` (`up`, `down`, `reset`, `logs`, `ps`, `help`) that builds and starts everything detached, waits, and prints the addresses, in place of `scripts/env.sh`; give every container a fixed `poopal-<service>` name in `docker-compose.yml`; test first in `apps/api/tests/unit/makefile.test.ts` and `compose.test.ts`
- [X] T196 Update the spec for banners (Update 6): banners appear at the top of the screen, close by themselves after about 5 seconds, and show a progress bar counting down (FR-004a, FR-004b, US5 scenario 9, the offline edge case)
- [X] T190 Make the map follow the app's dark mode switch instead of the device's appearance (FR-031a): name the `light` theme on the page in `apps/mobile/src/lib/theme.ts` and `apps/mobile/index.html`; test first in `apps/mobile/tests/e2e/map-clean.spec.ts`
- [X] T191 Stack the Sign in and Sign up buttons, each the full width, in `apps/mobile/src/features/settings/SettingsView.vue` (FR-070); test first in `apps/mobile/tests/e2e/layout.spec.ts`
- [X] T192 Change the map controls: no message when no toilets are in view (FR-031), the add button in the page color with a dark icon (FR-039), a round cluster badge (`apps/mobile/src/features/map/cluster-badge.ts`, FR-032), and the locations button at the bottom right above the add button with a toilet-and-person icon, spaced like the right margin (FR-048), with a full-width search bar; test first in `apps/mobile/tests/unit/cluster-badge.test.ts`, `apps/mobile/tests/component/list-button.test.ts`, and `apps/mobile/tests/e2e/map-browse.spec.ts`
- [X] T193 Frame search results to fit (FR-036): pass the area a place covers (`bounds`, from the geocoder's bounding box) through `apps/api/src/services/geocoder.ts`, `apps/api/src/routes/geocode.ts`, and `contracts/openapi.yaml`, and fit it on screen in `apps/mobile/src/features/map/ToiletLayer.vue`, never closer than street level (zoom 16); test first in `apps/api/tests/unit/geocoder.test.ts`, `apps/api/tests/integration/geocode.test.ts`, and `apps/mobile/tests/e2e/map-browse.spec.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies. T017 (Android spike) should finish before T033.
- **Foundational (Phase 2)**: depends on Setup. Blocks every story.
- **User Stories (Phases 3 to 11)**: all depend on Foundational.
- **Polish (Phase 12)**: depends on the stories you ship.

### User Story Dependencies

- **US1 (P1)**: starts after Foundational. Its Log new entry button is wired in US2.
- **US2 (P1)**: starts after Foundational and uses US1's repository and Dashboard (T049, T052).
- **US3 (P2)**: needs US1's repository (T049) and Dashboard (T052).
- **US4 (P2)**: needs Foundational and the nearby route from US2 (T062). Its entered-here icon is fed by US2 entries.
- **US5 (P3)**: needs US4's map (T090) and the Unpinned Location request from US2 (T069).
- **US6 (P3)**: needs US4's map and US5's suggestions (T087, T102).
- **US7 (P3)**: needs US6's list (T119) and US5's events (T104).
- **US8 (P3)**: needs Foundational and the realtime service. It is independent of US5 to US7 apart from the pending count shown on the admin Dashboard.
- **US9 (P3)**: needs Foundational and the sync engine from US2 (T067) for the carry-over.

### Within Each User Story

- Test tasks first, and each MUST fail for the expected reason before its implementation task is started.
- API routes and services before the screens that call them.
- Repositories and helpers before components.
- Story complete before its checkpoint is signed off.

### Parallel Opportunities

- Setup tasks marked [P] (T002 to T005, T007 to T009, T012 to T014, T016) can run in parallel.
- In Foundational, the test tasks T018, T021, T023, T026, T027, T030, T032, T035, T037, T039 and T041 can run in parallel with each other.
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
- SC-002 (90% of first-time users record an entry unaided) is measured with real users after launch, so no automated task covers it.
- Tasks that only set up configuration or infrastructure (T010, T011, T015, T012, T043) have no test of their own. They are checked by the smoke steps in the quickstart validation task.
