# Architecture

How Poopal is put together: the parts, where each kind of data lives, and how a request moves through them.
The reasons behind each choice are in
[`specs/001-poop-tracker-toilet-finder/research.md`](specs/001-poop-tracker-toilet-finder/research.md), and
the API contract is in [`contracts/`](specs/001-poop-tracker-toilet-finder/contracts/).

## The parts

```mermaid
flowchart LR
  subgraph phone["Phone (Tauri 2 shell)"]
    ui["Vue 3 app"]
    sqlite[("SQLite on the device")]
    store[("Tauri store: session token")]
    ui --- sqlite
    ui --- store
  end
  subgraph server["Server"]
    api["API (Hono on Node)"]
    pg[("PostgreSQL + PostGIS")]
    s3[("S3 storage: photos")]
    smtp["SMTP: reset emails"]
    api --- pg
    api --- s3
    api --- smtp
  end
  geo["Geocoder (Nominatim)"]
  ui -- "HTTPS, bearer token" --> api
  api -- "server-sent events" --> ui
  ui -- "presigned upload and download" --> s3
  api --> geo
```

The code is a pnpm workspace with three packages:

| Package           | What it is                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `apps/mobile`     | The Vue 3 app and the Tauri 2 shell around it. The same app runs as a browser build in development  |
| `apps/api`        | The Hono API, the Drizzle schema and migrations, the maintenance jobs, and the development seed     |
| `packages/shared` | Zod schemas and limits that both sides must agree on, such as the 5-suggestion cap and photo limits |

## The app (`apps/mobile`)

Vue 3 with Vue Router and Pinia, styled with Tailwind CSS 4 and shadcn-vue (Reka UI). The map is mapcn-vue on
MapLibre GL, drawn with the bundled openstreetmap-style over OpenFreeMap's tiles, the charts are Unovis, and animations use Motion for Vue. Server data goes through TanStack
Query.

- `src/features/` holds one folder per area: `dashboard` (the tracker and the admin analytics), `logging`,
  `map` (the map, details drawer, add flow, locations list, review dialog), `settings`, and `auth`.
- `src/lib/` holds what the features share: the API and auth clients, the device database, sync, realtime,
  geolocation, the clock, and token storage.
- `src-tauri/` is the Rust shell. It has almost no custom Rust: it wires up the SQL, store, and geolocation
  plugins and declares the window's permissions.

Two things are behind small interfaces so the same code runs on a phone, in the browser build, and in tests:

- **The database.** `lib/local-db/executor.ts` defines a `SqlExecutor` with `execute` and `select`. On a device
  it is the Tauri SQL plugin. In the browser build and in tests it is SQLite compiled to WebAssembly.
- **Time, network, and position.** The clock, the network monitor, and geolocation are injected, so tests
  set them. In the browser build, `?pos=lat,lng` in the URL fakes the position.

## The API (`apps/api`)

Hono with `@hono/zod-openapi`, so each route's request and response are Zod schemas and the OpenAPI
document at `/openapi.json` comes from the code. Routes are thin: they check input and roles, then call a
service.

| Folder          | What it holds                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| `src/routes/`   | Locations, entries, uploads, geocode, analytics, activity, events (SSE), and the password reset page |
| `src/services/` | The rules: suggestions and their limit, decisions, analytics, the geocoder, storage, realtime        |
| `src/auth/`     | Better Auth (email and password, bearer sessions, rate limits) and the admin role check              |
| `src/db/`       | The Drizzle schema and the postgres.js client                                                        |
| `src/jobs/`     | An in-process runner for two clean-up jobs: unused photo uploads and old deletion records            |
| `drizzle/`      | Generated SQL migrations                                                                             |
| `seed/`         | Sample data for development, loaded only into an empty database                                      |

## Where data lives

| Data                                     | Where                                                        | Why there                                                          |
| ---------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| Poop entries of a signed-out user        | SQLite on the device                                         | Tracking works without an account and without a network            |
| Poop entries of a signed-in user         | SQLite on the device, synced to PostgreSQL                   | The screens read the device, so saving never waits for the network |
| Accounts, sessions, roles                | PostgreSQL (Better Auth tables)                              |                                                                    |
| Toilet locations, suggestions, decisions | PostgreSQL with PostGIS                                      | Nearest-toilet and map-area queries are indexed geometry queries   |
| Activity pings for the admin charts      | PostgreSQL                                                   |                                                                    |
| Photos                                   | S3-compatible storage                                        | Uploaded and read straight from storage with presigned URLs        |
| Session token                            | Tauri store on a device, `localStorage` in the browser build | Moving it to the OS keychain is a launch item                      |
| Theme choice                             | SQLite on the device, mirrored in `localStorage`             | The page can pick the theme before the database opens              |

## How things flow

**Logging an entry.** The app writes the entry to the device database and the screen updates at once. For a
signed-in user the entry also joins an outbox. The sync engine (`lib/sync/sync-engine.ts`) sends pending
entries when the network is there and pulls changes made on other devices. Signing in carries the
signed-out entries into the account. Signing out warns about entries not yet sent.

**Suggesting a toilet.** The app asks the API for an upload ticket per photo, uploads each photo straight to
storage with the presigned URL, then sends the suggestion with the photo ids. The API checks the 5-pending
limit inside the transaction that saves the suggestion, holding a lock for the user, so two devices cannot
both slip past it.

**Live updates.** A change and its announcement are written in one transaction: the service saves the row
and calls PostgreSQL `pg_notify` on the `poopal_events` channel. Each API instance listens once and forwards
each event to the open `/v1/events` streams that may see it (everyone, admins, or named users). Events carry
ids, statuses, and counts, never personal details. The app reads the stream with `fetch`, so the bearer token
can be sent, and reconnects and refetches after a drop. This is how an admin's approval reaches other
screens within two seconds.

**Admin analytics.** The Dashboard reads counts and series computed in SQL. The API caches the counts for 2
seconds and the series for 30, so many open dashboards do not each run the queries.

**Place search.** The app asks the API, and the API asks the geocoder. That keeps the user's address away
from the provider, lets the API cache results, and keeps the public Nominatim limit of one call a second.

## Development stack

One `docker compose up` starts everything ([`docker-compose.yml`](docker-compose.yml)):

```mermaid
flowchart LR
  postgres[("postgres")] --> setup["setup (runs once)"]
  s3[("s3")] --> setup
  setup --> api["api"]
  mailpit["mailpit"] --> api
  api --> web["web (browser build)"]
```

`setup` uses the API image. It creates the photo bucket, applies the migrations, and loads the sample data
when the database has no accounts, then exits. The API starts only if `setup` succeeds, and the app's
dev server starts once the API answers. The source is mounted into `api` and `web`, so saved changes reload.
The native shells run on the developer's machine and use their own dev server.

## Tests

| Level       | Tool                      | Runs against                                                |
| ----------- | ------------------------- | ----------------------------------------------------------- |
| Unit        | Vitest                    | Plain functions, with injected clock, network, and position |
| Component   | Vitest and Vue Test Utils | Vue components with SQLite in WebAssembly                   |
| Integration | Vitest                    | The API against the real PostgreSQL and storage in Docker   |
| End to end  | Playwright                | The browser build and the real API in Docker                |

CI runs all of them on every pull request. Which test proves which spec scenario is listed in
[`scenario-coverage.md`](specs/001-poop-tracker-toilet-finder/scenario-coverage.md). How the work is done
(test first, branches, pull requests, merging) is in [`CONSTITUTION.md`](CONSTITUTION.md).
