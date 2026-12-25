# Implementation Plan: Poop Tracker and Toilet Finder

**Branch**: None yet. The constitution names feature branches `feature/task-###`, and no task id is assigned. | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-poop-tracker-toilet-finder/spec.md`

## Summary

Poopal is a mobile-first app with two halves. The tracker lets anyone log poops on their phone, with or without an account, and read them back as a count, a history, a calendar, and a chart. The finder shows approved toilet locations on a map, lets signed-in users suggest new ones, and gives admins a review queue and a usage dashboard.

The app is a Tauri 2 shell around a Vue 3 web UI. Signed-out entries live in an on-device SQLite database, and the same database acts as an offline cache and outbox for signed-in users. Shared data lives in PostgreSQL (with PostGIS for nearest-toilet and map-area queries) behind a small TypeScript API. The API uses Better Auth for accounts, sends live updates over server-sent events, and keeps photos in S3-compatible storage. Every supporting service runs in Docker Compose for development. Research decisions are in [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 5.x in strict mode for the app, the API, and the shared package. Node.js 24 LTS for the API and tooling. Rust (stable, 1.94 or newer, as the Tauri SQL and geolocation plugins require) for the Tauri shell, with almost no custom Rust.

**Primary Dependencies**:
- App: Vue 3.5, Vite, Vue Router, Pinia, TanStack Query for Vue, Tailwind CSS 4, shadcn-vue (Reka UI) with its Drawer, Dialog, Tooltip, Progress, Calendar, Chart, and Sonner components, Motion for Vue (`motion-v`), mapcn-vue (MapLibre GL), VeeValidate with Zod, date-fns, the Better Auth Vue client, and the Tauri plugins `sql`, `geolocation`, and `store`.
- API: Hono with `@hono/zod-openapi`, Better Auth (email and password, bearer sessions), Drizzle ORM with drizzle-kit, `postgres` (postgres.js), Nodemailer, the AWS SDK S3 client, and Pino.
- Shared: Zod schemas and limits used by both sides.

**Storage**:
- PostgreSQL 17 with PostGIS for shared data.
- SQLite on the device (through the Tauri SQL plugin) for entries, the sync outbox, and settings.
- S3-compatible object storage for photos (MinIO from Chainguard in development).
- Session token in the Tauri store plugin.

**Testing**: Vitest for unit, component, and API integration tests, with `@vue/test-utils` for components. Playwright for browser end-to-end tests against the real API and services in Docker. A contract test suite checks API responses against the OpenAPI document. See [research.md](./research.md) for the SQLite approach in tests.

**Linting and formatting**: ESLint (flat config) with `eslint-plugin-vue` and `typescript-eslint`, Prettier, `vue-tsc` and `tsc` for type checks, `cargo fmt` and `cargo clippy` for the Rust shell.

**Target Platform**: Android and iOS through Tauri 2 mobile, with desktop builds and a browser build for development and end-to-end tests. iOS builds need macOS, so the Linux development machine targets Android and desktop first.

**Project Type**: Mobile app with an API (pnpm workspace with an app, an API, and one shared package).

**Performance Goals**:
- Saving an entry shows in the history and count in under 1 second (SC-001).
- The map stays responsive with 5,000 locations in the loaded area (SC-008).
- Admin Dashboard figures load in under 3 seconds (SC-015).
- Decisions reach other open screens within 2 seconds (SC-007).
- Admin figures are no more than 1 minute old (FR-068).

**Constraints**:
- Phone-first layouts that work at 360 px wide with no sideways scroll (SC-009).
- Logging works offline for everyone and syncs later for signed-in users (FR-024, FR-025).
- Role checks happen on the server only (FR-029).
- The 5-pending-suggestions limit holds under concurrent requests (FR-038).
- Admin days use UTC.

**Scale/Scope**: The spec sets no user count, so the plan targets 10,000 accounts, up to 50,000 saved locations, and about 200 open event streams on one API instance. Nine user stories, roughly 14 screens and dialogs. If real usage goes well past this, revisit the single-instance assumptions in research.md.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan meets it | Result |
|-----------|-----------------------|--------|
| I. Code Quality | ESLint, Prettier, and `vue-tsc` or `tsc` run on every workspace. `cargo fmt` and `cargo clippy` run on the shell. All run in CI and as pre-merge gates. | Pass |
| II. Test-First | `tasks.md` will list each test task before the code it covers. Bug fixes start with a failing test. | Pass |
| III. Test Integrity | All three test levels exist: unit, integration against real PostgreSQL in Docker, and Playwright end-to-end tests for the main journeys. Time, network, and location go through injectable adapters so tests stay deterministic. Every acceptance scenario in the spec maps to a test in `tasks.md`. CI runs the full suite on every pull request. | Pass |
| IV. Maintainability and Simplicity | One API, one app, one shared package. Each dependency is justified in research.md with what it replaces, its maintenance status, and its license. The shared package has two callers (app and API). The SQL executor interface has two real implementations (Tauri SQL and SQLite compiled to WebAssembly). Cross-module decisions are recorded in research.md. | Pass |
| V. Small, Traceable Changes | `tasks.md` will split work into tasks that each fit one small pull request. Branches follow `feature/task-###` and commits follow `commit-format`. | Pass |
| Development environment | One `docker compose up` starts every service and the app's browser build, prepares the database and the sample data on the first start, and needs nothing but Docker. Stop and reset are one command each, documented in the README. The native app shells run on the host. | Pass |
| Toolchain TODO | This plan names the formatter, linter, type checker, and test runner above. The constitution lists them as of v1.4.1. | Pass |

No violations, so Complexity Tracking stays empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-poop-tracker-toilet-finder/
├── spec.md
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── openapi.yaml
│   └── realtime-events.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks command, not created by /speckit-plan)
```

### Source Code (repository root)

```text
.
├── docker-compose.yml          # postgres+postgis, minio, mailpit, setup (one-shot), api, web
├── .env.example                # optional: moved ports, device addresses
├── docker/
│   ├── api.Dockerfile          # dev image for the API and the setup service
│   ├── web.Dockerfile          # dev image for the app's browser build (Vite)
│   └── postgres/init/          # extension setup run at first start
├── package.json                # root scripts: env:up, env:down, env:reset, lint, typecheck, test
├── pnpm-workspace.yaml
├── eslint.config.js
├── .prettierrc
├── README.md                   # start, stop, reset, and test commands (FR-080)
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── app.ts          # Hono app assembly
│   │   │   ├── server.ts       # Node entry point
│   │   │   ├── auth/           # Better Auth setup, role middleware
│   │   │   ├── db/             # Drizzle schema and client
│   │   │   ├── routes/         # locations, entries, uploads, geocode, analytics, activity, events, me
│   │   │   ├── services/       # suggestions, analytics, geocoder, storage, mailer, realtime
│   │   │   ├── jobs/           # in-process runner, photo cleanup, tombstone purge
│   │   │   └── lib/            # clock, errors, logger
│   │   ├── drizzle/            # generated SQL migrations
│   │   ├── seed/               # sample data for development
│   │   └── tests/
│   │       ├── unit/
│   │       ├── integration/
│   │       └── contract/
│   └── mobile/
│       ├── src/
│       │   ├── main.ts
│       │   ├── App.vue
│       │   ├── router.ts
│       │   ├── components/
│       │   │   ├── ui/         # shadcn-vue components and mapcn-vue map
│       │   │   └── TabBar.vue
│       │   ├── features/
│       │   │   ├── dashboard/  # tracker view and admin analytics view
│       │   │   ├── logging/    # log-entry drawer and unpinned dialog
│       │   │   ├── map/        # map, details drawer, add flow, list drawer, review dialog
│       │   │   ├── settings/
│       │   │   └── auth/
│       │   ├── lib/            # api client, auth client, local-db, sync, geolocation, realtime, clock
│       │   ├── stores/
│       │   └── styles/
│       ├── src-tauri/          # Rust shell, capabilities, tauri.conf.json
│       └── tests/
│           ├── unit/
│           ├── component/
│           └── e2e/            # Playwright
└── packages/
    └── shared/
        ├── src/                # Zod schemas, limits, enums
        └── tests/
```

**Structure Decision**: Mobile app plus API in a pnpm workspace. The app and the API are separate because the app ships to phones and the API runs on a server. `packages/shared` holds the Zod schemas and limits (such as the 5-suggestion cap and the photo limits) that both sides must agree on. The app keeps feature folders so each user story's screens and logic sit together.

## Complexity Tracking

No constitution violations, so there is nothing to justify here.

## Constitution Check, after design

The Phase 1 design keeps every gate from the table above passing.

- The data model adds no tables that the spec does not need. The one extra, the outbox column set on local entries, comes from FR-025.
- The API has one endpoint group for each user-facing capability and no generic layers.
- The test plan in [quickstart.md](./quickstart.md) covers each user story with a runnable check, and `tasks.md` will carry the scenario-to-test mapping Principle III requires.
