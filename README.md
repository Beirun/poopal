# Poopal

A mobile-first poop tracker and toilet finder. A Tauri 2 shell wraps a Vue 3 app. A small Hono API
with PostgreSQL holds the shared data. The design lives in
[`specs/001-poop-tracker-toilet-finder/`](specs/001-poop-tracker-toilet-finder/): the spec, plan,
research, data model, contracts, and tasks.

## What it does

- **Track:** log a poop at Home, an Unpinned Location, or a nearby toilet. The Dashboard shows a count for
  any period, a history, a calendar, and a chart. Entries live on the device first, so logging works with no
  network, and they join the account when the user signs in.
- **Find toilets:** a map with clustered toilet icons, search, a details drawer, and a list of locations.
- **Suggest toilets:** signed-in users add a toilet with photos. A regular user can have 5 waiting for review.
- **Review (admins):** approve or disapprove with a 10 second confirmation, and a usage Dashboard with four
  counts and two charts.
- **Accounts:** sign up and in, change name and password, reset a forgotten password by email, delete the
  account, and switch to dark mode.

The code is in three packages: `apps/mobile` (the Vue app and the Tauri shell), `apps/api` (the Hono API,
database migrations, and the seed), and `packages/shared` (the schemas and limits both sides use).

## Prerequisites

- Docker with Docker Compose
- Node.js 24 and pnpm 12 (`corepack enable` or `npm install -g pnpm@12`)
- Rust stable, 1.94 or newer, for the Tauri shell
- For Android: Android Studio or the command-line tools with the NDK, and `NDK_HOME` set
- For iOS: a Mac with Xcode (not possible on Linux)

## Quick start

```bash
pnpm install
cp .env.example .env     # adjust only if you need a device to reach the services
pnpm env:up              # Postgres + PostGIS, storage, Mailpit, and the API
pnpm dev:web             # the app in a browser at http://localhost:1420
```

## Environment commands

| Command          | What it does                                                                      |
| ---------------- | --------------------------------------------------------------------------------- |
| `pnpm env:up`    | Start every supporting service, create the photo bucket, apply migrations         |
| `pnpm env:down`  | Stop everything. Data stays in Docker volumes                                     |
| `pnpm env:reset` | Drop all data, start fresh, apply migrations, and load the sample data (the seed) |

| Service                 | Address                                             |
| ----------------------- | --------------------------------------------------- |
| API                     | http://localhost:8787                               |
| PostgreSQL              | localhost:5433 (user, password, database: `poopal`) |
| Storage (S3 API)        | http://localhost:9000                               |
| Storage console         | http://localhost:9001                               |
| Mailpit (caught emails) | http://localhost:8025                               |

Docker covers local development only. The app shell and the mobile toolchains run on your machine.

## Sample accounts (development only)

`pnpm env:reset` creates these. The password for all of them is `poopal-dev-1234`.

| Account           | Email                | Role  |
| ----------------- | -------------------- | ----- |
| Test user         | `user@poopal.test`   | user  |
| Second test user  | `user2@poopal.test`  | user  |
| Test admin        | `admin@poopal.test`  | admin |
| Second test admin | `admin2@poopal.test` | admin |

The seed also adds seven pending suggestions (the second test user has exactly five, so the add button
starts grayed out for them) and 36 demo accounts with a year of activity, so the admin Dashboard charts have
a shape. The demo accounts have no password. `pnpm --filter @poopal/api seed` runs the seed again without
resetting anything.

## Run the app

```bash
pnpm dev:web       # browser build, SQLite runs in WebAssembly
pnpm dev:tauri     # desktop window
pnpm dev:android   # Android emulator or device
```

In the browser build, add `?pos=lat,lng` to the URL to set a fake device position.

## Reaching the services from a device

`localhost` on an Android emulator or a phone is the device itself. Set the addresses in `.env`:

| Where the app runs          | `VITE_API_BASE_URL`                         |
| --------------------------- | ------------------------------------------- |
| Browser or desktop window   | `http://localhost:8787`                     |
| Android emulator            | `http://10.0.2.2:8787`                      |
| A phone on the same network | `http://<your computer's LAN address>:8787` |

Also set `S3_PUBLIC_ENDPOINT` to an address the device can reach, so photo upload and download links
work. Debug builds on Android allow cleartext HTTP to these hosts. Release builds use HTTPS only.

## Checks

```bash
pnpm lint               # ESLint, Prettier, cargo fmt, cargo clippy
pnpm typecheck          # vue-tsc and tsc
pnpm test               # unit and component tests
pnpm test:rust          # Rust tests
pnpm test:integration   # API tests against the Docker services (run pnpm env:up first)
pnpm test:e2e           # Playwright against the browser build and the Docker services
```

CI runs the same checks on every pull request, and again on `main` after a release or hotfix merges.

## Running it for real

The API refuses to start with `NODE_ENV=production` unless these are set to real values. The development
ones are published in `docker-compose.yml`, so they are rejected on purpose.

| Variable                                         | What it is                                                                    |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| `AUTH_SECRET`                                    | At least 32 random characters. Signs sessions                                 |
| `DATABASE_URL`                                   | The PostgreSQL address (with PostGIS)                                         |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY`                 | Credentials for the photo storage                                             |
| `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_BUCKET` | Where photos are stored, and the address a phone reaches them at              |
| `API_BASE_URL`                                   | The public address of the API. Reset emails link to it                        |
| `ALLOWED_ORIGINS`                                | Comma separated list of origins that may call the API. Nothing else gets CORS |
| `SMTP_HOST`, `SMTP_PORT`                         | The mail server that sends reset emails                                       |
| `RATE_LIMIT`                                     | `on` or `off`. Left out, it is on in production and off otherwise             |

The development reset route (`/dev/reset-suggestions`) is never mounted in production. Rate limits are kept in
the memory of each API instance, so with more than one instance the real limit is that many times higher.
The open launch decisions (map tiles, geocoder, hosting, email provider) are listed in
`specs/001-poop-tracker-toilet-finder/research.md`, section 9.

## Native builds

The browser build is what the automated tests run against. The Rust side of the Tauri shell passes
`pnpm lint:rust` in CI, but the desktop and Android builds have not been run on a device or emulator yet: the SQL plugin, geolocation,
the token store, the photo picker, and the touch behavior still need checking on Android. iOS needs a Mac
with Xcode and has not been tried.

## Working on this repository

- Branches start from `staging` and are named `<type>/<task-###>`, for example `chore/task-012`.
  Each task is one pull request into `staging`, merged with squash and merge after CI passes.
  `main` is production, and only release and hotfix branches reach it, also through a pull request.
- Commit messages follow `<Type>: <Imperative description>`. See the constitution in
  `.specify/memory/constitution.md`.
- Write the test first, watch it fail, then write the code.
