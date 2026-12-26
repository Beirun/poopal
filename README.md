# Poopal

A mobile-first poop tracker and toilet finder. A Tauri 2 shell wraps a Vue 3 app. A small Hono API
with PostgreSQL holds the shared data. The design lives in
[`specs/001-poop-tracker-toilet-finder/`](specs/001-poop-tracker-toilet-finder/): the spec, plan,
research, data model, contracts, and tasks. [`ARCHITECTURE.md`](ARCHITECTURE.md) gives the overview.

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

To run and try the app, you only need Docker with Docker Compose. Everything else runs in containers.

To work on the code, also install:

- Node.js 24 and pnpm 12 (`corepack enable` or `npm install -g pnpm@12`), for the checks and tests
- Rust stable, 1.94 or newer, for the Tauri shell
- For Android: Android Studio or the command-line tools with the NDK, and `NDK_HOME` set
- For iOS: a Mac with Xcode (not possible on Linux)

## Quick start

```bash
make up
```

It builds the images, starts everything in the background, waits until each service is ready, and prints the
addresses. Then open http://localhost:1420 and sign in with a sample account below. Without `make`, the same
thing is `docker compose up -d --build --wait`.

The first start builds two images and pulls the rest, which takes a few minutes. It then creates the photo
bucket, applies the database migrations, and loads the sample data. Later starts take seconds and keep your
data. A change you save shows up straight away: the page reloads, and the API restarts by itself.

No `.env` file is needed. Copy `.env.example` to `.env` only to move a port or to let a phone reach the
services (see below).

## Start, stop, reset

| What                     | Command      | Without `make`                                   |
| ------------------------ | ------------ | ------------------------------------------------ |
| Start everything         | `make up`    | `docker compose up -d --build --wait`            |
| Stop, keeping the data   | `make down`  | `docker compose down`                            |
| Reset to the sample data | `make reset` | `docker compose down -v`, then the start command |
| Follow the logs          | `make logs`  | `docker compose logs -f api web`                 |
| See what is running      | `make ps`    | `docker compose ps -a`                           |

`make help` lists them. `make up` and `make reset` take `SERVICES=` to start only some services and what they
need, for example `make reset SERVICES=api`. Reset deletes all data, so the next start loads the sample data
again. The `pnpm env:up`, `env:down`, and `env:reset` scripts call the same targets.

The containers have fixed names: `poopal-postgres`, `poopal-s3`, `poopal-mailpit`, `poopal-setup`,
`poopal-api`, and `poopal-web`. So only one copy of the stack runs at a time.

| Service                 | Address                                             | Port setting                        |
| ----------------------- | --------------------------------------------------- | ----------------------------------- |
| App (browser build)     | http://localhost:1420                               | `WEB_PORT`                          |
| API                     | http://localhost:8787                               | `API_PORT`                          |
| PostgreSQL              | localhost:5433 (user, password, database: `poopal`) | `POSTGRES_PORT`                     |
| Storage (S3 API)        | http://localhost:9000                               | `S3_PORT`                           |
| Storage console         | http://localhost:9001                               | `S3_CONSOLE_PORT`                   |
| Mailpit (caught emails) | http://localhost:8025 (SMTP on 1025)                | `MAILPIT_PORT`, `MAILPIT_SMTP_PORT` |

If a port is already taken on your machine, the service that needs it fails to start and Docker names the
port. Set its setting in `.env`, for example `WEB_PORT=1421`, and start again. The automated tests expect the
default ports.

The `setup` service (`poopal-setup`) runs once on each start and then exits. If it fails (for example, a
migration does not apply), `make up` stops with an error and the API and the app do not start;
`docker compose logs setup` shows why.

Docker covers local development only. The desktop and Android shells run on your machine.

## Sample accounts (development only)

The first start creates these. The password for all of them is `poopal-dev-1234`.

| Account           | Email                | Role  |
| ----------------- | -------------------- | ----- |
| Test user         | `user@poopal.test`   | user  |
| Second test user  | `user2@poopal.test`  | user  |
| Test admin        | `admin@poopal.test`  | admin |
| Second test admin | `admin2@poopal.test` | admin |

The sample data also has eight approved toilets, seven pending suggestions (the second test user has exactly
five, so the add button starts grayed out for them), and 36 demo accounts with a year of activity, so the
admin Dashboard charts have a shape. The demo accounts have no password. It loads only into an empty
database, so it never overwrites your own data. `pnpm --filter @poopal/api seed` loads it again on purpose.

## Run the app

The stack already serves the browser build at http://localhost:1420. In it, add `?pos=lat,lng` to the URL to
set a fake device position.

The native shells run on your machine and use their own dev server on port 1420, so stop the stack's one first:

```bash
docker compose stop web   # free port 1420; the API and the services keep running
pnpm install
pnpm dev:tauri            # desktop window
pnpm dev:android          # Android emulator or device
```

`docker compose start web` (or `make up`) brings the browser build back.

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
pnpm test:integration   # API tests against the Docker services (run make up first)
pnpm test:e2e           # Playwright against the browser build on port 1420 (make up first)
```

CI runs the same checks on every pull request, and again on `main` after a release or hotfix merges.

## Running it for real

The API refuses to start with `NODE_ENV=production` unless these are set to real values. The development
ones are published in `docker-compose.yml`, so they are rejected on purpose.

| Variable                                         | What it is                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AUTH_SECRET`                                    | At least 32 random characters. Signs sessions                                                                                                          |
| `DATABASE_URL`                                   | The PostgreSQL address (with PostGIS)                                                                                                                  |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY`                 | Credentials for the photo storage                                                                                                                      |
| `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_BUCKET` | Where photos are stored, and the address a phone reaches them at                                                                                       |
| `API_BASE_URL`                                   | The public address of the API. Reset emails link to it                                                                                                 |
| `ALLOWED_ORIGINS`                                | Comma separated list of origins that may call the API. Nothing else gets CORS                                                                          |
| `SMTP_HOST`, `SMTP_PORT`                         | The mail server that sends reset emails, such as Resend (`smtp.resend.com`, 465)                                                                       |
| `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`      | The sign-in for that server. `SMTP_SECURE=true` opens with TLS; left out, only port 465 does                                                           |
| `MAIL_FROM`                                      | The sender of reset emails, on a domain verified with the provider, for example `Poopal <no-reply@your-domain>`                                        |
| `GEOCODER_URL`, `GEOCODER_KEY`                   | Place search. A Nominatim-compatible service such as LocationIQ (`https://us1.locationiq.com/v1`) and its key. The public Nominatim service is refused |
| `RATE_LIMIT`                                     | `on` or `off`. Left out, it is on in production and off otherwise                                                                                      |

The development reset route (`/dev/reset-suggestions`) is never mounted in production. Rate limits are kept in
the memory of each API instance, so with more than one instance the real limit is that many times higher.
The open launch decisions (map tiles, geocoder, hosting, email provider) are listed in
`specs/001-poop-tracker-toilet-finder/research.md`, section 9.

## Native builds

Android was checked on 2026-12-25 with a debug build on an Android 36 emulator (x86_64, Pixel 7 profile).
The device database, the session store, location, the photo picker, the map, sign-in, and sync all work,
and back closes an open drawer before it leaves the screen. `research.md` section 2.1 has the details.

To build a debug APK and install it on a running emulator:

```bash
export ANDROID_HOME=$HOME/Android/Sdk ANDROID_SDK_ROOT=$HOME/Android/Sdk   # both must name the same SDK
export NDK_HOME=$ANDROID_HOME/ndk/29.0.14206865
cd apps/mobile
VITE_API_BASE_URL=http://10.0.2.2:8787 pnpm tauri android build --debug --apk --target x86_64
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

- Gradle stops with "different paths to the SDK" when `ANDROID_HOME` and `ANDROID_SDK_ROOT` differ.
- For photos, start the stack with `S3_PUBLIC_ENDPOINT=http://10.0.2.2:9000` (see the section above), or
  upload links point at the emulator itself.
- The emulator's fake position reaches only its GPS. Send it with `adb emu geo fix <longitude> <latitude>`
  while the app is asking for a position.
- A debug APK is about 170 MB, because nothing is optimized.

Not checked yet:

- A real Android phone.
- `pnpm dev:android` (live reload on a device) and the desktop window (`pnpm dev:tauri`).
- Release builds: a signing key, a version code that follows the release tags (`tauri.conf.json` still says
  0.1.0), and the production hosts in the Content Security Policy, which today allows only the development
  API and storage ports and OpenFreeMap's tiles (`research.md` section 9).

iOS needs a Mac with Xcode, and none of it has been tried:

- Run `pnpm tauri ios init` and add `NSLocationWhenInUseUsageDescription` to `Info.plist`.
- Check the same list on an iPhone simulator: the device database, the session store, location, the photo
  picker, the controls clearing the notch and the home indicator, and the edge-swipe back gesture with a
  drawer open.
- Set up App Store signing.

## Working on this repository

- Branches start from `staging` and are named `<type>/<task-###>`, for example `chore/task-012`.
  Each task is one pull request into `staging`, merged with squash and merge after CI passes, and the
  branch is deleted once it merges.
- `main` is production and always holds the latest release. Only release and hotfix branches reach
  it, also through a pull request. A release branch is cut from `main`, takes the chosen commits from
  `staging` as cherry-picks, and is named after its version, for example `release/v1.2.0`. It is kept
  after the release as the record of what shipped. `main` is not merged back into `staging`.
- GitHub enforces this on `main` and `staging`: changes arrive only through a pull request whose three CI
  checks pass and whose branch is up to date with its target, with no exceptions for admins. So a pull
  request that falls behind is rebased, and CI runs again, before it merges.
- Commit messages follow `<Type>: <Imperative description>`.
- Write the test first, watch it fail, then write the code.

The full rules are in [`CONSTITUTION.md`](CONSTITUTION.md). How the app, the API, and the development stack
fit together is in [`ARCHITECTURE.md`](ARCHITECTURE.md).
