# Poopal

A mobile-first poop tracker and toilet finder. A Tauri 2 shell wraps a Vue 3 app. A small Hono API
with PostgreSQL holds the shared data. The design lives in
[`specs/001-poop-tracker-toilet-finder/`](specs/001-poop-tracker-toilet-finder/): the spec, plan,
research, data model, contracts, and tasks.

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

| Account          | Email               | Role  |
| ---------------- | ------------------- | ----- |
| Test user        | `user@poopal.test`  | user  |
| Second test user | `user2@poopal.test` | user  |
| Test admin       | `admin@poopal.test` | admin |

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

CI runs the same checks on every pull request.

## Working on this repository

- Branches start from `staging` and are named `<type>/<task-###>`, for example `chore/task-012`.
  `main` is production, and only release and hotfix branches reach it.
- Commit messages follow `<Type>: <Imperative description>`. See the constitution in
  `.specify/memory/constitution.md`.
- Write the test first, watch it fail, then write the code.
