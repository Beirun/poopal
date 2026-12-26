# Research: Poop Tracker and Toilet Finder

Phase 0 output for [plan.md](./plan.md). Each entry gives the decision, the reason, and what else was considered. The stack named in the spec's Input (Tauri 2, Vue, Tailwind CSS, shadcn-vue, Motion for Vue, mapcn-vue, PostgreSQL, SQLite, Docker) is fixed. Everything else below was open.

No `NEEDS CLARIFICATION` items remain. The last section lists items that are open but do not block design.

## 1. Application shell and UI

### 1.1 Shell and UI framework

- **Decision**: Tauri 2 with a Vue 3.5 single-page app built by Vite, written in TypeScript. Vue Router with hash history for the three tabs, Pinia for UI state.
- **Rationale**: Fixed by the request. Hash history avoids server routing in the webview.
- **Alternatives**: none, the stack was specified.

### 1.2 Component library, charts, calendar, toasts

- **Decision**: shadcn-vue on Reka UI and Tailwind CSS 4, using its Drawer (Vaul), Dialog, Tooltip, Progress, Calendar and Range Calendar, Chart (Unovis), Switch, Checkbox, Input, Form (VeeValidate and Zod), and Sonner components. Dark mode through the shadcn-vue theme tokens on the default monochrome theme.
- **Rationale**: Every control the spec asks for has a shadcn-vue component. The chart component wraps Unovis, which gives the line and bar charts. The Calendar accepts custom day cells, which is how the poop icon and count badge are drawn. The Progress component drives the 10-second countdown.
- **Alternatives**: Chart.js or ECharts for charts (rejected, a second visual system outside shadcn-vue). A hand-built calendar (rejected, accessibility and keyboard behavior are already solved).

### 1.3 Animation

- **Decision**: `motion-v` (Motion for Vue). Use `motion` components with `initial`, `animate`, and `exit` inside `AnimatePresence` for the sliding search bar, floating buttons, and tab bar, and `layoutId` for the active tab pill.
- **Rationale**: Fixed by the request. The docs confirm install with `npm install motion-v` and the `AnimatePresence` exit support the hide and show behavior needs.
- **Alternatives**: CSS transitions alone (rejected, exit animations on removed elements are awkward without a presence helper).
- **Constraint**: respect the OS "reduce motion" setting by shortening or skipping animations. This costs little and keeps the app usable.

### 1.4 Map

- **Decision**: mapcn-vue, installed with `npx shadcn-vue@latest add https://mapcn-vue.com/r/map.json`. It copies components into `components/ui/map/` and adds `maplibre-gl`. Use `Map`, `MapMarker`, and `MapClusterLayer`. The screen draws its own toilet and cluster layers, and shows no zoom, locate, or credit controls.
- **Rationale**: Fixed by the request. It is MIT licensed, built on MapLibre GL, styled with Tailwind, and has a `MapClusterLayer` that uses MapLibre's built-in clustering and emits `point-click`.
- **Risk**: the project is small and young (about 20 commits and 11 stars at the time of research), and the docs for cluster click events and custom cluster badges are thin. The components are copied into our repo, so we can patch them. If the cluster layer cannot show a count badge or a toilet icon, drop down to MapLibre's API for that layer (a `symbol` layer for the toilet icon and the `point_count` property for the badge). This stays inside `components/ui/map/`.
- **Alternatives**: plain `maplibre-gl` with our own wrappers (kept as the fallback), Leaflet (rejected, no vector clustering and weaker mobile performance).
- **Tiles**: OpenFreeMap tiles and fonts, drawn with openstreetmap-style, a Google Maps-like light and dark style bundled in the app (T184, launch-decisions.md decision 1). mapcn-vue's default CARTO basemaps were used before that, and their free terms rule out commercial use.

### 1.5 Server state and forms

- **Decision**: TanStack Query for Vue for server data, with query invalidation driven by the realtime stream. VeeValidate with Zod for forms, using the Zod schemas from `packages/shared`.
- **Rationale**: The app needs caching, retries, and "invalidate when the server says so", which TanStack Query does without custom code. Sharing Zod schemas means the form and the API validate the same rules.
- **Alternatives**: hand-written fetch composables (rejected, they would grow into a worse version of the same thing).

## 2. Local storage and offline behavior

### 2.1 On-device database

- **Decision**: SQLite through the official Tauri SQL plugin (`tauri-plugin-sql` with the `sqlite` feature, JS package `@tauri-apps/plugin-sql`). Migrations run from JavaScript through the same `SqlExecutor` the tests use (section 2.2), so the SQL under test is the SQL that ships. Capabilities `sql:default` and `sql:allow-execute` are granted.
- **Rationale**: Fixed by the request. The plugin is official and lists Android and iOS. The docs page does not state a support level for mobile, so a spike on a real Android device is the first task for this area.
- **Alternatives**: IndexedDB or `localStorage` (rejected, the request names SQLite and the data is relational).
- **Android check (T017, 2026-12-25)**: a debug build ran on an Android 36 emulator (x86_64, Google APIs image, Pixel 7 profile), built with NDK r29 and pointed at the Docker stack through `http://10.0.2.2:8787`. No spike code was needed: the real app was the test.
  - **SQL plugin:** the Dashboard read and wrote entries, and an entry survived a restart. `poopal.db` sits in the app's data folder.
  - **Store plugin:** the session survived a restart (`session.json`).
  - **Geolocation plugin:** the permission prompt offered precise and approximate. A low-accuracy request never answered on the emulator, because Android serves it from network location only, so the app now asks for high accuracy (T179).
  - **Network and CORS:** sign-in, the carry-over of signed-out entries, sync, the map, place search, and a suggestion with a photo all worked against the API from the `http://tauri.localhost` origin. Debug builds allow plain HTTP through the template's `usesCleartextTraffic` setting, and release builds do not, so no separate network security file was added.
  - **Android project:** `apps/mobile/src-tauri/gen/android` is committed, with the coarse and fine location permissions and the GPS `uses-feature` (not required) in the manifest. iOS (`pnpm tauri ios init`, `NSLocationWhenInUseUsageDescription`) still needs a Mac.

### 2.2 Keeping tests honest

- **Decision**: all local data access goes through one small `SqlExecutor` interface (`execute` and `select`). The production implementation calls the Tauri SQL plugin. A second implementation runs SQLite compiled to WebAssembly (`@sqlite.org/sqlite-wasm`) and is used in Vitest, in Playwright, and when running the UI in a plain browser.
- **Rationale**: Principle III needs real SQL in tests, not mocks. The executor is the only part that differs, so the migrations and queries are tested as written. Two implementations also satisfy Principle IV's rule that an abstraction needs more than one user.
- **Alternatives**: `better-sqlite3` in Node tests (rejected, it cannot run in the browser, so Playwright would need a third path). Mocking the plugin (rejected, hides SQL mistakes).

### 2.3 Offline entries and sync

- **Decision**: the device database is the read model for the tracker Dashboard. Each entry has a client-generated UUID, an owner (null while signed out), and a sync state. For a signed-in user, new entries are written locally first, then pushed to the API with an idempotent `PUT /entries/{id}`. Deletes are pushed as `DELETE` and the server keeps a short-lived tombstone so other devices learn about them. The app pulls changes with a cursor (`GET /entries/changes`) on launch, on reconnect, and when the realtime stream says entries changed.
- **Rationale**: Meets FR-024 to FR-026 and SC-004 with one mechanism. Client UUIDs make retries and the sign-in carry-over safe, so nothing is lost or duplicated. Reading from the local database keeps history, calendar, and chart instant and offline.
- **Carry-over on sign-in**: entries with no owner get the new user's id and a pending sync state, then the push runs.
- **Sign-out**: before signing out, count pending rows and warn the user (spec edge case). After sign-out, delete rows owned by the user from the device. Rows from signed-out use have no owner and stay (FR-076).
- **Conflicts**: entries are append-mostly. A delete wins over a later push of the same id. Two devices cannot edit the same entry, since entries cannot be edited, only deleted.
- **Alternatives**: a sync framework such as PowerSync or ElectricSQL (rejected, large dependencies for a single table), or online-only reads for signed-in users (rejected, breaks the offline requirement).

### 2.4 Session token storage

- **Decision**: store the Better Auth bearer token with the official Tauri store plugin (`tauri-plugin-store`).
- **Rationale**: No community plugin to trust, and iOS can evict webview `localStorage`. The token is revocable on the server and expires.
- **Known gap**: the store plugin is a plain file inside the app sandbox, not the OS keychain. Community plugins (`tauri-plugin-secure-keystore`, `tauri-plugin-keyring-store`) wrap Android Keystore and iOS Keychain, but they are young and unverified here. Revisit after the first release. The token lives behind one small `tokenStorage` module so swapping it touches one file.
- **Alternatives**: Stronghold (the Tauri team's suggestion, but it does not use the OS keychain and adds a password prompt story), `localStorage` (rejected, eviction risk).

### 2.5 Device location

- **Decision**: `tauri-plugin-geolocation` on devices, `navigator.geolocation` in the browser build, behind one `getPosition()` function that picks the right one.
- **Rationale**: The plugin lists Android and iOS and gives `checkPermissions`, `requestPermissions`, and `getCurrentPosition`. iOS needs `NSLocationWhenInUseUsageDescription` in `Info.plist`. The wrapper also lets Playwright feed a fixed position.
- **Privacy**: the device position is used only for the nearest-toilets query and is not stored. An entry stores a place, never coordinates.

## 3. Backend

### 3.1 API framework

- **Decision**: Hono on Node.js 24 LTS with `@hono/zod-openapi`, so each route's Zod schema produces the OpenAPI document that `contracts/openapi.yaml` mirrors.
- **Rationale**: Small, fully typed, and one language across app, API, and shared schemas. Zod validation comes from `packages/shared`.
- **Spike result**: the same 31 checks (validation, OpenAPI from Zod, a typed client, Better Auth, the suggestion-limit race, SSE over `NOTIFY`, presigned uploads, drizzle-kit) pass on Hono under Vitest on Node and again under Bun. An Elysia on Bun spike also passed its checks. Hono stays because it keeps Vitest, can emit real SSE comment lines, and its client types make `.default()` fields optional. Two Hono notes: set a `defaultHook` that returns 422 for validation failures, and chain `.openapi(...)` routes before plain routes so the route types survive. Comparison: `poopal-hono-spike/COMPARISON.md`.
- **Alternatives**: Elysia on Bun (tested and viable: terser routes and an end-to-end typed client, but it cannot emit SSE comment lines, its client types require `.default()` fields, it would add a second test runner, and its v2 line is still in beta), Fastify (equally good, larger surface), NestJS (rejected, too heavy for this size), a Rust API with Axum (rejected, splits the language and the team's Vue and TypeScript skills do not carry over), Supabase (rejected for development: its local stack is many containers, and the realtime and role rules would move into database policies that are harder to test).

### 3.2 Accounts, sessions, roles

- **Decision**: Better Auth with email and password enabled, the bearer plugin for token auth from the webview, scrypt password hashing (the default), `user.deleteUser.enabled` for account deletion, and a `role` column on the user (`user` or `admin`) that clients can never set (`input: false`). Do not use Better Auth's admin plugin.
- **Rationale**: It covers sign-up, sign-in, sign-out, password reset by email, and account deletion, which are exactly FR-072 to FR-075, so there is no hand-rolled security code. The role lives in our own column and our own middleware checks it on every admin route (FR-029). A community issue report says Better Auth's admin plugin endpoints stay reachable with a bearer token and cannot be switched off one by one. We did not confirm that ourselves, but skipping the plugin avoids an admin surface we do not need either way.
- **Password reset**: `sendResetPassword` sends the link through our mailer. Set the token lifetime to 1 hour explicitly to match the spec. Add a test that the request endpoint answers the same way for known and unknown addresses (FR-073). The docs do not state this behavior, so the test decides.
- **Account deletion**: confirm with the password. A `beforeDelete` hook blocks admins (spec: admins are removed by the team). Foreign keys do the rest: entries and activity records cascade, and `submitted_by` and `decided_by` on locations become null so suggestions stay (FR-075).
- **Sign-up role**: sign-up always creates `user`. Admins are made by a seed script or a one-off SQL change run by the team (FR-028).
- **Request context**: three middleware functions share one session lookup: `requireUser`, `requireAdmin`, and `optionalUser`. `optionalUser` attaches the user when a valid token is sent and lets the request through otherwise. Public routes whose answer depends on the caller use it: the locations list (FR-049), location details (`viewerHasEntered`), and the event stream.
- **Origins**: Better Auth `trustedOrigins` and the CORS middleware both read `ALLOWED_ORIGINS`. It holds the dev browser origin and the Tauri webview origins (`tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost`).
- **Reset page**: the reset link opens an API-hosted HTML page (`apps/api/src/routes/reset-page.tsx`) that posts to `/api/auth/reset-password`. A mobile deep link would need another plugin, so this is simpler.
- **Alternatives**: Lucia-style hand-rolled sessions (rejected, more security code to own), Auth.js (rejected, weaker fit for non-browser clients), a hosted auth provider (rejected, adds a vendor and cost for a standard flow).

### 3.3 Database and queries

- **Decision**: PostgreSQL 17 with PostGIS. Drizzle ORM and drizzle-kit for schema and SQL migrations, with the `postgres` driver. Locations store a `geography(Point, 4326)` column with a GiST index.
- **Rationale**: PostGIS gives the two queries the spec needs as indexed operations: nearest N approved toilets (`ORDER BY geom <-> point LIMIT 10`) and approved toilets inside the map view (`ST_Intersects` with an envelope). Both stay fast at the 50,000-location planning target. The `postgis/postgis` image is a drop-in for the Docker environment.
- **Alternatives**: plain latitude and longitude columns with a bounding-box filter (works at small scale, but nearest-first ordering needs hand-written distance math), `earthdistance` (older, no spatial index story as good as GiST on geography).
- **Pinning**: image tags and package versions are pinned in `docker-compose.yml` and the lockfile at implementation time.

### 3.4 Suggestion limit under concurrency

- **Decision**: inside one transaction, take a per-user advisory lock (`pg_advisory_xact_lock` on a hash of the user id), count the user's pending suggestions, and insert only if the count is under 5. Admin submissions skip the count and insert as approved.
- **Rationale**: FR-038 says the server must stop two devices from going over the limit. The lock serializes a single user's inserts without blocking other users.
- **Alternatives**: a unique partial index trick (cannot express "at most 5"), serializable isolation with retries (works, but harder to reason about and test).

### 3.5 Realtime updates

- **Decision**: server-sent events from `GET /v1/events`. The client reads the stream with `fetch` (so it can send the bearer header) and reconnects with backoff. The API publishes events through PostgreSQL `LISTEN` and `NOTIFY`, so more than one API instance works later without new infrastructure.
- **Rationale**: Every realtime need is one-way, server to client: status changes (FR-052), new pending suggestions, the quota that re-enables the add button, and "entries changed" pings for other devices. SSE is simpler than WebSocket for that, and `NOTIFY` is already in the database. Delivery within 2 seconds (SC-007) is easy at this size.
- **Alternatives**: WebSocket (two-way, which nothing needs), polling (works for the admin figures but not for the 2-second target), a message broker (extra service for no gain).
- **Heartbeat**: the server sends a named `ping` event about every 25 seconds, and the app reconnects after 60 seconds with nothing received. A spike showed that Elysia's generator-based SSE cannot emit a comment line (`: keep-alive` came out wrapped as a `data:` message), and the app reads the stream with `fetch` and parses events itself, so a named event costs nothing and does not depend on the server framework.
- **Admin figures**: the admin Dashboard refetches every 30 seconds and when a pending-count event arrives. That keeps figures under the 1-minute limit (FR-068).

### 3.6 Photos

- **Decision**: S3-compatible object storage. The app asks the API for a presigned upload URL per photo (`POST /v1/uploads/photos`), uploads directly, then sends the photo ids with the suggestion. The API checks that each object exists, is an image, and is within the size limit, and that there are at most 5. MinIO runs in development, using the Chainguard image (see below). Unreferenced uploads are deleted after 24 hours.
- **Photo reads**: the bucket stays private. `GET /v1/locations/{id}` returns presigned GET URLs valid for 1 hour, built with `S3_PUBLIC_ENDPOINT` so a phone can reach them.
- **Client setting**: create the S3 client with `requestChecksumCalculation: "WHEN_REQUIRED"`. With the AWS SDK default, a presigned PUT URL carries a CRC32 checksum of an empty body. RustFS rejected such uploads with `BadDigest`, and Chainguard MinIO accepted them, so the failure depends on the server. The setting worked on both, and a stricter production provider could reject the default. An integration test signs a real URL and uploads real bytes to the development storage to catch this. The URL is signed with the exact `ContentLength`, and an oversize upload was refused with 403 in the spike.
- **Limits** (the spec asked for limits, defaults chosen here): up to 5 photos per location, 5 MB each after the app shrinks them to at most 1600 px on the long side. Types: JPEG, PNG, WebP.
- **Rationale**: Keeps image bytes out of the API process and out of PostgreSQL. The S3 interface works with any production provider.
- **Development image**: `cgr.dev/chainguard/minio`. The upstream `minio/minio` image is no longer on Docker Hub, and the quay.io copy refused anonymous pulls when tested. The Chainguard image is a maintained fork (a release dated 2026-12-21 was current at test time) and passed the presigned upload, read-back, and signed-size checks in the spike. Practical notes from the spike: it runs as UID 65532, so on a fresh Docker volume the compose service needs `user: "0:0"` for development. It has no shell or curl, so use `/minio/health/live` from the host instead of a container healthcheck. Only the `latest` tag was tested. Whether pinned versions need a paid Chainguard plan is not yet checked, so record the image digest in the compose file if tags are limited. RustFS also passed the checks and is the fallback.
- **Alternatives**: store images in PostgreSQL (rejected, bloats backups), upload through the API (rejected, ties up the API on slow mobile links).

### 3.7 Address search and place names

- **Decision**: the API proxies two geocoding calls: forward search for the search bar (`GET /v1/geocode`) and reverse lookup that turns a pin into the location text (done inside `POST /v1/locations`). The first provider is OpenStreetMap's Nominatim. Results are cached, calls are queued to one per second, and a descriptive `User-Agent` is sent. If reverse lookup fails, the location text falls back to the coordinates (spec assumption).
- **Rationale**: Proxying hides the user's IP from the provider and keeps the key and provider swappable. The search bar submits a query on enter and does not search while typing, which fits Nominatim's public usage policy.
- **Limit**: the public Nominatim service is for light use. Production needs a self-hosted instance or a paid provider (section 9).
- **Searching saved toilets**: the same search endpoint also matches approved locations by their location text with a `pg_trgm` index.
- **Alternatives**: calling the provider straight from the app (rejected, leaks user IPs and spreads the key), a paid geocoder from day one (deferred).

### 3.8 Email

- **Decision**: Nodemailer over SMTP. Mailpit in Docker catches reset emails in development.
- **Rationale**: Any production email provider speaks SMTP, so the code does not change.
- **Alternatives**: a provider SDK (ties us to one vendor early).

### 3.9 Analytics queries

- **Decision**: compute the admin figures with SQL on demand, cached in memory for 30 seconds. Registered users over time uses `generate_series` with a running count of `user.created_at`. Active users per period count distinct users in `activity_record`. Day boundaries use UTC. A client sends one activity ping when the app opens, returns from the background, or signs in. The server stores at most one row per user per UTC day and ignores pings older than 7 days or in the future.
- **Rationale**: At the planning scale these queries are cheap, and there is no second store to keep in sync. A deleted account's rows disappear through the foreign key, so totals count only existing accounts (spec assumption).
- **Alternatives**: pre-aggregated rollup tables (rejected until the data is large enough to need them).

### 3.10 Maintenance jobs

- **Decision**: a small in-process interval runner (`apps/api/src/jobs/index.ts`, started by `server.ts`) runs two jobs: delete unattached photo uploads after 24 hours, and purge entry tombstones (`poop_entry.deleted_at`) after 30 days. A failing job is logged and does not stop the others.
- **Rationale**: Two light jobs on a single instance do not justify a queue or an external scheduler. If the API runs on several instances later, each job's delete is idempotent, so running it twice is safe.
- **Alternatives**: a database scheduler extension (rejected, extra setup), an external cron (rejected, a second thing to deploy).

## 4. Testing and quality tooling

- **Unit and component**: Vitest, with `@vue/test-utils` and happy-dom for components. Time, randomness, network, and location go through injectable adapters (a fake clock, a fake fetch, a fake position source) so tests are deterministic (Principle III).
- **API integration**: Vitest against the real PostgreSQL and MinIO from Docker Compose. Each test file works in its own schema or a cleaned database. Tests cover the suggestion limit race, the decision race, role checks, activity pings, and sync idempotency.
- **Contract**: a suite that checks API responses against `contracts/openapi.yaml`.
- **End-to-end**: Playwright against the browser build and the Dockerized API. It uses the WebAssembly SQLite executor and a fake position. It covers the main journeys of each user story. A small set of native smoke tests with `tauri-driver` on desktop is a later addition, not part of the first tasks.
- **Lint and format**: ESLint flat config with `eslint-plugin-vue` and `typescript-eslint`, Prettier, `vue-tsc` and `tsc`, `cargo fmt`, and `cargo clippy`.
- **CI**: a pipeline that runs lint, type checks, unit, integration (services from the same Compose file), and end-to-end tests on every pull request. The host provider is not decided (section 9).

## 5. Development environment

- **Decision**: one `docker-compose.yml` at the repository root, started with a plain `docker compose up`, following the pattern of an existing team project. Six services: `postgres` (PostGIS), `s3` (MinIO, with an `mc ready` healthcheck), `mailpit`, a one-shot `setup`, `api` (source mounted, restarts on change), and `web` (the app's browser build on Vite, source mounted, reloads on change). `setup` uses the API image and runs, in order, the bucket script, the migrations, and `seed/first-start.ts`, which loads the sample data only when the `user` table is empty. The API waits for `setup` to finish successfully and for a healthy Mailpit, and `web` waits for a healthy API, so a failed step stops the stack instead of running it half prepared (FR-083). Every published port reads its own variable with the old default (`WEB_PORT`, `API_PORT`, `POSTGRES_PORT`, `S3_PORT`, `S3_CONSOLE_PORT`, `MAILPIT_PORT`, `MAILPIT_SMTP_PORT`), and no `.env` is required. A root `Makefile`, like the team's other project, wraps the Compose commands: `make up` (build, start detached, wait until ready, print the addresses), `make down`, `make reset`, `make logs`, and `make ps`; the `pnpm env:*` scripts call it (T195). Every container has a fixed `poopal-<service>` name, so `docker ps` shows `poopal-api` rather than `poopal-api-1`. Seed data holds a test user, a test admin, a handful of approved locations, and several pending suggestions (FR-078).
- **Rationale**: Meets FR-077 to FR-083 and SC-011 with Docker as the only install for trying the app. The native shells still run on the host (desktop window or Android device), as the constitution says, and they need port 1420 for their own dev server, so the README has them stop the `web` service first.
- **node_modules in containers**: each service mounts named volumes over `node_modules` (root, its app, and `packages/shared`), filled from its image. Without the one over `packages/shared`, a machine with no local install would leave the shared package unable to resolve `zod`, and a machine with one would mix host builds into the container. After a dependency change, `docker compose up --build` rebuilds the images; a stale volume needs `docker compose down -v` (or removing that one volume).
- **CI**: the integration job starts only `api` and what it needs (`make reset SERVICES=api`). The end-to-end job starts the whole stack, and Playwright reuses the `web` service on port 1420.
- **Alternatives considered**: keeping the app on the host with `pnpm dev:web` (needs Node and pnpm just to try the app, which is what this change removes); running migrations and the seed inside the API's start command (a failure would leave the API restarting in a loop instead of stopping with a clear error); a wrapper script as the only entry point (the team pattern, and the request, is `docker compose up` itself).
- **Reaching the services from a device**: `localhost` on an Android emulator or a phone is the device itself. `API_BASE_URL` (and `VITE_API_BASE_URL` for the app) is `http://10.0.2.2:8787` on the emulator and the host's LAN address on a phone. `S3_PUBLIC_ENDPOINT` is the storage address clients use, applied when signing presigned URLs. Debug builds on Android need a network security config allowing cleartext HTTP to those hosts. Release builds use HTTPS only.
- **Platform note**: iOS builds require macOS, so on this Linux machine the plan targets Android, desktop, and the browser. iOS is built on a Mac or macOS CI.

## 6. Repository layout

- **Decision**: a pnpm workspace with `apps/mobile`, `apps/api`, and `packages/shared`. No build orchestrator for now.
- **Rationale**: Two deployables and one shared contract. The shared package has two real users, as Principle IV requires. `pnpm -r` is enough to run scripts across them.
- **Alternatives**: Turborepo or Nx (rejected until build times justify them), two separate repositories (rejected, the shared schemas would need publishing).

## 7. Dependency review (Principle IV)

| Dependency | Replaces or provides | Maintenance and license |
|------------|---------------------|-------------------------|
| Tauri 2 and its `sql`, `geolocation`, `store` plugins | Shell, SQLite, location, token storage | Official, MIT or Apache-2.0 |
| Vue, Vue Router, Pinia, Vite | App framework | Active, MIT |
| TanStack Query for Vue | Caching, retries, invalidation | Active, MIT |
| Tailwind CSS, shadcn-vue, Reka UI, Unovis, vue-sonner | Styling, components, charts, toasts | Active, MIT |
| `motion-v` | Animation | Active, MIT |
| mapcn-vue (copied into repo) and `maplibre-gl` | Map components | mapcn-vue is young and small, MIT. MapLibre is active, BSD-3-Clause. Patchable because the source is in our repo |
| Zod | Forms and API validation, shared by the app and the API | Active, MIT |
| date-fns | Date math in tracking views | Active, MIT |
| `@sqlite.org/sqlite-wasm` | SQLite for tests and browser | Maintained by the SQLite project, public domain |
| Hono, `@hono/zod-openapi`, `@hono/node-server` | API framework and OpenAPI | Active, MIT |
| Better Auth | Accounts, sessions, reset, deletion | Active, MIT |
| Drizzle ORM, drizzle-kit, `postgres` | Schema, migrations, queries | Active, Apache-2.0 and Unlicense |
| Nodemailer | SMTP email | Active, MIT-0 |
| AWS SDK S3 client and presigner | Presigned uploads | Active, Apache-2.0 |
| Pino | Logging | Active, MIT |
| Vitest, `@vue/test-utils`, happy-dom, Playwright | Testing | Active, MIT and Apache-2.0 |
| ESLint, Prettier, `typescript-eslint`, `eslint-plugin-vue` | Lint and format | Active, MIT |
| `vue-tsc` | Type check for Vue files | Active, MIT |
| Ajv and `yaml` | Validate API responses against `contracts/openapi.yaml` in contract tests | Active, MIT and ISC |
| `@lucide/vue` | Icons | Active, ISC |
| `class-variance-authority`, `clsx`, `cn`, `tailwind-merge`, `tw-animate-css` | Class names and animations that the shadcn-vue components import | Active, MIT and Apache-2.0 |
| `@vueuse/core`, `@internationalized/date` | Helpers the shadcn-vue components and the calendar use | Active, MIT |
| `tsx` | Runs the API and the seed in development | Active, MIT |
| `@better-auth/cli` | Generates Better Auth's database tables (development only) | Active, MIT |

Exact versions and license checks are recorded in the lockfile and in each dependency's pull request.

Two dependencies were removed at the end (T157) because nothing used them: VeeValidate, which only the generated
form components imported (the forms here validate with Zod directly), and those unused generated components
(`dialog`, `form`, `range-calendar`, `scroll-area`, `skeleton`). The `shadcn-vue` command line tool moved to
development dependencies, since it only scaffolds components and does not ship in the app.

## 8. Decisions that cross modules

- Entry ids are generated on the device (UUID v4) and used as the primary key everywhere. This is what makes sync and carry-over safe.
- The "entered here" count and the "has entered" flag are derived from entries linked to a location. There is no separate visit record.
- Entered-here precedence: the icon is active when the server's `viewerHasEntered` or a local non-deleted linked entry says so. The number N always comes from the server and ignores entries still waiting to be sent, so a pending entry can show an active icon before N changes.
- Roles are checked in one API middleware and one app-side guard that only hides screens. The server decides (FR-029).
- Error codes for expected failures are fixed names, such as `suggestion_limit_reached` and `already_decided`, listed in [contracts/openapi.yaml](./contracts/openapi.yaml), so the app can show the right message and test it.

### Decisions that changed during implementation

- **Live updates use server-sent events**, not WebSockets, as decided in section 3. Events carry ids, statuses and
  counts only, and there is no replay: after a reconnect the app fetches again.
- **The admin Dashboard caches for 2 seconds (the four counts) and 30 seconds (the charts)**, not 30 seconds for
  everything. With 30 seconds, a refresh caused by a new suggestion could still show the old count.
- **Activity pings are per user and per day.** The device's `activity_outbox` has no owner column, so a different
  person signing in on the same phone drops the previous person's unsent pings and never sends them as themselves.
- **Account deletion requires the password in the request,** through a Better Auth hook. By default a session that is
  still "fresh" from signing in could delete without it.
- **Entries made while signed out join the account at sign-in** by changing their owner, and are removed from the
  device at sign-out. The pull cursor is forgotten at sign-out, so the next sign-in fetches everything.
- **Dark mode is saved in `app_setting` and mirrored in localStorage,** which a small script in `index.html` reads
  before the first paint.
- **The map credit moved to Settings.** The map shows no zoom buttons, locate button, or credit label.
- **Every control is at least 44 px** (buttons, fields, calendar cells), and a drawer returns focus to what opened it.
- **Browser tests retry once in CI,** since a shared runner is slower than a laptop. A test that needs the retry is
  reported as flaky.

## 9. Open items that do not block design

The launch decisions below were made on 2026-12-25. Each one's choice, owner, and reasons are in
[launch-decisions.md](./launch-decisions.md).

- **Map data credit**: shown in an About section on the Settings screen, since the map itself shows no credit label. It uses the wording and links the map style declares. Before launch, check each provider's current attribution terms, and revisit this if the tile provider changes (see the production map tiles item).
- **Production map tiles**: decided. OpenFreeMap tiles with the bundled openstreetmap-style (T184, launch-decisions.md decision 1).
- **Production geocoding**: decided. LocationIQ's free tier, through the `GEOCODER_URL` and `GEOCODER_KEY` settings (T186).
- **Hosting, database, and storage in production**: decided. An Oracle Cloud Always Free server running the same Compose stack, with photos on Cloudflare R2's free tier. The production Compose file is still to write.
- **Email provider**: decided. Resend's free plan, which needs SMTP sign-in and the sender address as settings (T188).
- **CI provider**: decided. GitHub Actions.
- **Token storage**: decided. The store plugin for launch, with the app's data kept out of Android backups (T187). Move to the OS keychain once a trustworthy plugin exists.
- **Tauri SQL plugin on mobile**: confirm on a real Android device in the first spike, since the docs do not state a support level.
- **Accessibility**: the spec has no explicit requirements. The plan relies on Reka UI and shadcn-vue defaults, 44 px minimum touch targets, and reduced-motion support.

### Security review (T155, 2026-12-24)

What was checked, and what was found.

- **Admin routes.** There are four: the decision route and the three analytics routes. Each returns 401 signed out and 403 for a regular user, and each is listed in `role-guard.test.ts`. A test in `security.test.ts` reads the route files and fails if a route that uses `requireAdmin` is missing from that list, so a new admin route cannot be added without a role test.
- **Rate limits.** They are now set explicitly in `apps/api/src/auth/auth.ts` for sign-in, sign-up, the reset request, the reset itself, password change, and account deletion (5 to 10 a minute for one address). They are on in production and off in development, so tests and local work are not slowed; `RATE_LIMIT=on|off` overrides it. The counts are kept in memory on each API instance, so with several instances the real limit is that many times higher. Moving them to the database or Redis is a launch item if more than one instance runs. Behind a proxy, the address comes from `X-Forwarded-For`, so the proxy must set it and the API must not be reachable around it.
- **CORS.** Only the origins in `ALLOWED_ORIGINS` get an `Access-Control-Allow-Origin`, never a wildcard, and credentials are not allowed (the app sends a bearer token). Tests cover an allowed origin, every configured origin, another site, a preflight from another site, and sign-in from another site.
- **Response headers.** The API now sends `X-Content-Type-Options: nosniff`, `X-Frame-Options`, and a referrer policy on every answer, and no `X-Powered-By`.
- **Production settings.** The API refuses to start in production on the development secret, the development database address, or the development storage keys, which `docker-compose.yml` publishes.
- **Secrets in the repository.** Only `.env.example` is tracked, and it holds development values. A search of the working tree and of the history for private keys and cloud key patterns found none.
- **Dependencies.** `pnpm audit --prod` reported 16 findings (4 high), all through the `shadcn-vue` command line tool, which was listed as a runtime dependency of the app. It is now a development dependency, and the audit reports one moderate finding, `esbuild` inside `better-auth`'s `drizzle-kit`, a build tool that does not ship in the app.
- **Tauri capabilities.** The main window has `core:default`, `sql:default`, `sql:allow-execute`, and `store:default`, plus three geolocation permissions on mobile. Each is used: the SQL plugin runs the device database, the store keeps the session token, and geolocation finds nearby toilets. `sql:allow-execute` lets the web view run any statement on the device database, which holds only that user's own entries. There is no file system, shell, HTTP, or dialog permission.
- **Content Security Policy (T182, 2026-12-25).** The native window now has a policy in `tauri.conf.json`: scripts only from the app itself (Tauri hashes the inline theme script in `index.html` when it builds), styles from the app plus inline styles (Vue, Motion, and MapLibre set them), connections only to Tauri's IPC, the API (port 8787), photo storage (port 9000), and the map tiles (`https://tiles.openfreemap.org` since T184; CARTO's `*.cartocdn.com` before), images from those plus `data:` and `blob:` (photo previews), the map worker only from the app's own files, and no plugins, foreign base URLs, or foreign form targets. The ports match any host so the emulator and a phone on the network both work in development. `wasm-unsafe-eval` is not needed: the native app uses the SQL plugin, and the WebAssembly SQLite runs only in the browser build, which this policy does not cover. A debug build on the Android emulator ran a reload, the map, both drawers, sign-in, sync, and a suggestion with a photo with no violations. `devCsp` is off, so `tauri dev` keeps Vite's live reload. Production adds its own API and storage hosts once those are chosen (launch-decisions.md).

## Sources

- mapcn-vue: <https://mapcn-vue.com/>, <https://mapcn-vue.com/docs/installation>, <https://mapcn-vue.com/docs/clusters>, <https://github.com/SoftCodefr/mapcn-vue>
- Motion for Vue: <https://motion.dev/docs/vue>
- Tauri SQL plugin: <https://v2.tauri.app/plugin/sql/>
- Tauri geolocation plugin: <https://v2.tauri.app/plugin/geolocation/>
- Better Auth: <https://www.better-auth.com/docs/authentication/email-password>, <https://www.better-auth.com/docs/concepts/users-accounts>, <https://www.better-auth.com/docs/plugins/bearer>, <https://better-auth.com/docs/plugins/admin>
- shadcn-vue chart: <https://www.shadcn-vue.com/docs/components/chart.html>
